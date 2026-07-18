const router = require('express').Router();
const ActivityLog = require('../models/ActivityLog');
const auth = require('../middleware/auth');
const role = require('../middleware/role');

/**
 * @swagger
 * /api/logs:
 *   get:
 *     summary: Get activity audit logs (admin only)
 *     tags: [Logs]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Array of activity logs with user info
 *       403:
 *         description: Forbidden
 */
router.get('/', auth, role('admin'), async (req, res) => {
  const logs = await ActivityLog.find()
    .populate('user', 'fullName email')
    .sort('-timestamp')
    .limit(500);
  res.json(logs);
});

module.exports = router;