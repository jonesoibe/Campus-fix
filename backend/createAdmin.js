require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const Role = require('./models/Role');

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const adminRole = await Role.findOne({ name: 'admin' });
  if (!adminRole) {
    console.log('Admin role not found – run seed.js first');
    process.exit(1);
  }
  const existing = await User.findOne({ email: 'admin@campusfix.com' });
  if (existing) {
    console.log('Admin already exists');
    process.exit(0);
  }
  await User.create({
    fullName: 'Admin User',
    email: 'admin@campusfix.com',
    password: 'admin1234',
    role: adminRole._id
  });
  console.log('Admin created: email=admin@campusfix.com, password=admin1234');
  process.exit(0);
}).catch(err => { console.error(err); process.exit(1); });