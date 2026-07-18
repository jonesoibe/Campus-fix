const jwt = require("jsonwebtoken");
const User = require("../models/User");

module.exports = async (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "Not authenticated" });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).populate("role");
    if (!req.user || !req.user.isActive) throw new Error();
    next();
  } catch (err) {
    res.status(401).json({ message: "Token invalid or expired" });
  }
};
