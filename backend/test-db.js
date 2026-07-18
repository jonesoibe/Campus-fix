// seed.js
require("dotenv").config();
const mongoose = require("mongoose");
const Role = require("./models/Role");
const Category = require("./models/Category");
mongoose.connect(process.env.MONGODB_URI).then(async () => {
  await Role.insertMany([
    { name: "student" },
    { name: "staff" },
    { name: "officer" },
    { name: "admin" },
  ]);
  await Category.insertMany([
    { name: "Electrical" },
    { name: "Plumbing" },
    { name: "Furniture" },
    { name: "Internet" },
    { name: "Classroom Equipment" },
    { name: "Hostel" },
  ]);
  console.log("Seed done");
  process.exit();
});
