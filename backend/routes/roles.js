const router = require("express").Router();
const Role = require("../models/Role");
const auth = require("../middleware/auth");
const roleMiddleware = require("../middleware/role");

/**
 * @swagger
 * /api/roles:
 *   get:
 *     summary: Get all roles (admin only)
 *     tags: [Roles]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of roles
 *       403:
 *         description: Forbidden
 */
router.get("/", auth, roleMiddleware("admin"), async (req, res) => {
  try {
    const roles = await Role.find();
    res.json(roles);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
