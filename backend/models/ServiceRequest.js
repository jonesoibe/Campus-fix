// backend/models/ServiceRequest.js
const mongoose = require("mongoose");

const statusUpdateSchema = new mongoose.Schema({
  status: {
    type: String,
    enum: ["open", "in_progress", "resolved", "closed"],
    required: true,
  },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  note: String,
  timestamp: { type: Date, default: Date.now },
});

const serviceRequestSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    location: {
      building: String,
      room: String,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    status: {
      type: String,
      enum: ["open", "in_progress", "resolved", "closed","discarded"],
      default: "open",
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium",
    },
    imageUrl: String,
    statusUpdates: [statusUpdateSchema],
  },
  { timestamps: true },
);

module.exports = mongoose.model("ServiceRequest", serviceRequestSchema);
