const router = require("express").Router();
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const { CloudinaryStorage } = require("multer-storage-cloudinary");
const ServiceRequest = require("../models/ServiceRequest");
const Category = require("../models/Category");
const User = require("../models/User");
const auth = require("../middleware/auth");
const role = require("../middleware/role");
const sendEmail = require("../utils/email");
const Role = require("../models/Role");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "campusfix",
    allowed_formats: ["jpg", "jpeg", "png"],
    transformation: [{ width: 800, height: 600, crop: "limit" }],
  },
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

// POST /api/requests – submit new request
/**
 * @swagger
 * /api/requests:
 *   post:
 *     summary: Submit a new service request (student/staff)
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - description
 *               - category
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               category:
 *                 type: string
 *                 description: Category ID
 *               priority:
 *                 type: string
 *                 enum: [low, medium, high, urgent]
 *               location:
 *                 type: object
 *                 properties:
 *                   building:
 *                     type: string
 *                   room:
 *                     type: string
 *     responses:
 *       201:
 *         description: Request created
 *       400:
 *         description: Validation error
 */
router.post("/", auth, role("student", "staff"), async (req, res) => {
  try {
    const {
      title,
      description,
      category: catId,
      location,
      priority,
    } = req.body;
    const category = await Category.findById(catId);
    if (!category) return res.status(400).json({ message: "Invalid category" });

    const existing = await ServiceRequest.findOne({
      requestedBy: req.user._id,
      title: title.trim(),
      category: category,
      createdAt: { $gt: new Date(Date.now() - 5 * 60 * 1000) }, // last 5 minutes
    });

    if (existing) {
      return res.status(409).json({
        message:
          "A similar request was submitted recently. Please wait before resubmitting.",
      });
    }

    const request = await ServiceRequest.create({
      title,
      description,
      category: catId,
      location,
      priority,
      requestedBy: req.user._id,
    });
    // Notify admins (simplified: find admin users and send email)
    const admins = await User.find({
      role: await Role.findOne({ name: "admin" })._id,
    });
    admins.forEach((admin) =>
      sendEmail(
        admin.email,
        "New Request Submitted",
        `Request #${request._id}: ${title}`,
      ),
    );
    global.io?.to("admin").emit("newRequest", request);
    res.status(201).json(request);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/requests – list requests based on role
/**
 * @swagger
 * /api/requests:
 *   get:
 *     summary: Get requests (filtered by role)
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *         description: Filter by status (open, in_progress, resolved, closed)
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *         description: Filter by category ID
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search in title
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: Page number (default 1)
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Items per page (default 10)
 *     responses:
 *       200:
 *         description: Array of requests with pagination
 *       401:
 *         description: Unauthorized
 */
router.get("/", auth, async (req, res) => {
  try {
    const { status, category, search, page = 1, limit = 10 } = req.query;
    let query = {};
    if (req.user.role.name === "student" || req.user.role.name === "staff") {
      query.requestedBy = req.user._id;
    } else if (req.user.role.name === "officer") {
      query.assignedTo = req.user._id;
    }
    if (status) query.status = status;
    if (category) query.category = category;
    if (search) query.title = { $regex: search, $options: "i" };

    const requests = await ServiceRequest.find(query)
      .populate("category requestedBy assignedTo", "name fullName email")
      .sort("-createdAt")
      .skip((page - 1) * limit)
      .limit(Number(limit));
    const total = await ServiceRequest.countDocuments(query);
    res.json({
      requests,
      total,
      page: Number(page),
      pages: Math.ceil(total / limit),
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// PUT /api/requests/:id – update request (officer/admin)
/**
 * @swagger
 * /api/requests/{id}:
 *   put:
 *     summary: Update request status or assign officer (officer/admin)
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Request ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [open, in_progress, resolved, closed]
 *               assignedTo:
 *                 type: string
 *                 description: Officer ID (admin only)
 *               note:
 *                 type: string
 *                 description: Optional note for status update
 *     responses:
 *       200:
 *         description: Request updated
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Request not found
 */
router.put("/:id", auth, role("officer", "admin"), async (req, res) => {
  try {
    const request = await ServiceRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: "Request not found" });
    const { status, assignedTo, note } = req.body;
    if (
      status &&
      !["open", "in_progress", "resolved", "closed"].includes(status)
    )
      return res.status(400).json({ message: "Invalid status" });

    // Status update with audit
    if (status && status !== request.status) {
      request.statusUpdates.push({
        status,
        updatedBy: req.user._id,
        note: note || `Status changed to ${status}`,
      });
      request.status = status;
      // Notify requester
      const requester = await User.findById(request.requestedBy);
      if (requester)
        sendEmail(
          requester.email,
          "Request Status Update",
          `Your request #${request._id} is now ${status}`,
        );
      // Real-time
      global.io
        ?.to(request.requestedBy.toString())
        .emit("requestUpdated", request);
    }
    if (assignedTo && req.user.role.name === "admin") {
      const officerRole = await Role.findOne({ name: "officer" }); // one DB call
      const officer = await User.findOne({
        _id: assignedTo,
        role: officerRole._id,
      });
      if (!officer) return res.status(400).json({ message: "Invalid officer" });
      request.assignedTo = assignedTo;
      sendEmail(
        officer.email,
        "New Assignment",
        `You have been assigned request #${request._id}`,
      );
    }
    await request.save();
    res.json(request);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// POST /api/requests/:id/upload – image upload
/**
 * @swagger
 * /api/requests/{id}/upload:
 *   post:
 *     summary: Upload an image for a request (requester/officer/admin)
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Request ID
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - image
 *             properties:
 *               image:
 *                 type: string
 *                 format: binary
 *                 description: Image file (jpg, jpeg, png)
 *     responses:
 *       200:
 *         description: Image uploaded, returns image URL
 *       400:
 *         description: No file or invalid format
 *       404:
 *         description: Request not found
 */
router.post("/:id/upload", auth, upload.single("image"), async (req, res) => {
  try {
    const request = await ServiceRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: "Request not found" });
    if (req.file) {
      request.imageUrl = req.file.path;
      await request.save();
    }
    res.json({ imageUrl: request.imageUrl });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

/**
 * @swagger
 * /api/requests/export/csv:
 *   get:
 *     summary: Export all requests as CSV (admin only)
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: CSV file download
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 *       403:
 *         description: Forbidden
 */
router.get("/export/csv", auth, role("admin"), async (req, res) => {
  const requests = await ServiceRequest.find().populate(
    "category requestedBy assignedTo",
    "name fullName email",
  );
  // Convert to CSV using a library like json2csv or manually build
  const csv = require("json2csv").parse(requests);
  res.header("Content-Type", "text/csv");
  res.attachment("requests.csv");
  res.send(csv);
});

// routes/requests.js
const { Parser } = require("json2csv"); // add at top

// ... existing code ...

/**
 * @swagger
 * /api/requests/export/csv:
 *   get:
 *     summary: Export requests as CSV (admin only)
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: CSV file download
 *       403:
 *         description: Forbidden
 */
router.get("/export/csv", auth, role("admin"), async (req, res) => {
  try {
    const requests = await ServiceRequest.find()
      .populate("requestedBy", "fullName email")
      .populate("assignedTo", "fullName email")
      .populate("category", "name")
      .lean();

    const data = requests.map((r) => ({
      ID: r._id,
      Title: r.title,
      Description: r.description,
      Category: r.category?.name || "",
      Status: r.status,
      Priority: r.priority,
      Building: r.location?.building || "",
      Room: r.location?.room || "",
      RequestedBy: r.requestedBy?.fullName || "",
      RequesterEmail: r.requestedBy?.email || "",
      AssignedTo: r.assignedTo?.fullName || "",
      OfficerEmail: r.assignedTo?.email || "",
      CreatedAt: new Date(r.createdAt).toISOString(),
      UpdatedAt: new Date(r.updatedAt).toISOString(),
    }));

    const fields = [
      "ID",
      "Title",
      "Description",
      "Category",
      "Status",
      "Priority",
      "Building",
      "Room",
      "RequestedBy",
      "RequesterEmail",
      "AssignedTo",
      "OfficerEmail",
      "CreatedAt",
      "UpdatedAt",
    ];
    const parser = new Parser({ fields });
    const csv = parser.parse(data);

    res.header("Content-Type", "text/csv");
    res.attachment("service_requests.csv");
    res.send(csv);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

/**
 * @swagger
 * /api/requests/{id}:
 *   delete:
 *     summary: Delete a service request (admin only)
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: The request ID to discard
 *     responses:
 *       200:
 *         description: Request deleted successfully
 *       403:
 *         description: Forbidden (admin only)
 *       404:
 *         description: Request not found
 */
router.delete("/:id", auth, role("admin"), async (req, res) => {
  try {
    const request = await ServiceRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: "Request not found" });

    await ServiceRequest.findByIdAndDelete(req.params.id);

    // Optional: log the action
    const logActivity = require("../utils/activityLogger");
    await logActivity(
      req.user._id,
      "REQUEST_DISCARDED",
      `Request ${req.params.id} deleted`,
    );

    res.json({ message: "Request discarded successfully" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/:id/discard', auth, role('admin'), async (req, res) => {
  const request = await ServiceRequest.findById(req.params.id);
  if (!request) return res.status(404).json({ message: 'Request not found' });

  request.status = 'discarded';
  request.statusUpdates.push({
    status: 'discarded',
    updatedBy: req.user._id,
    note: 'Discarded by admin'
  });
  await request.save();

  res.json({ message: 'Request discarded' });
});

module.exports = router;
