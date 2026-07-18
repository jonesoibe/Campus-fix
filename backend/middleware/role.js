module.exports = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user)
      return res.status(401).json({ message: "Not authenticated" });
    const roleName = req.user.role.name;
    if (!allowedRoles.includes(roleName))
      return res.status(403).json({ message: "Access denied" });
    next();
  };
};
