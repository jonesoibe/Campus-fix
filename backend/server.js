require("dotenv").config();
const express = require("express");
const http = require("http");
const socketIo = require("socket.io");
const cors = require("cors");
const connectDB = require("./config/db");
const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/users");
const requestRoutes = require("./routes/requests");
const categoryRoutes = require("./routes/categories");
const rateLimit = require("express-rate-limit");

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: { origin: process.env.FRONTEND_URL || "*" },
});

// Middleware
app.use(cors({ origin: process.env.FRONTEND_URL || "*" }));
app.use(express.json());
app.use("/api/logs", require("./routes/logs"));

const morgan = require("morgan");
const logger = require("./utils/logger");

// Stream Morgan to Winston
const morganStream = {
  write: (message) => logger.http(message.trim()), // 'http' level in winston
};
app.use(morgan("combined", { stream: morganStream }));

// Database
connectDB();

// Swagger
const swaggerUi = require("swagger-ui-express");
const swaggerSpec = require("./swagger"); // Create a swagger.js with basic info
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Serve the raw JSON spec
app.get("/api-docs.json", (req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.json(swaggerSpec);
});

// Then the interactive UI
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/requests", requestRoutes);
app.use("/api/categories", categoryRoutes);

// WebSocket setup
io.on("connection", (socket) => {
  socket.on("join", (role) => {
    socket.join(role); // e.g., 'student', 'officer', 'admin'
  });
  // The server will emit events like 'requestUpdated' to appropriate rooms via controllers
  global.io = io; // attach to global for use in routes (or use dependency injection)
});

const PORT = process.env.PORT || 5000;
process.on("uncaughtException", (err) => {
  logger.error("Uncaught Exception:", err);
  process.exit(1);
});

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: { message: "Too many requests, please try again later." },
});
app.use("/api", limiter); // apply to all API routes

// Stricter limit for auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: "Too many login attempts, please try again later." },
});
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/forgot-password", authLimiter);

const helmet = require("helmet");
app.use(helmet());

const mongoSanitize = require("express-mongo-sanitize");
app.use(mongoSanitize()); // prevents NoSQL injection

// Against HTTP Parameter Pollution
const hpp = require("hpp");
app.use(hpp());

const corsOptions = {
  origin: process.env.FRONTEND_URL || "http://localhost:3000",
  credentials: true,
};
app.use(cors(corsOptions));

app.use(express.json({ limit: "100kb" })); // restrict payload size

// Last error handler
app.use((err, req, res, next) => {
  console.error(err); // log internally
  res.status(500).json({ message: "Something went wrong" });
});

process.on("unhandledRejection", (reason, promise) => {
  logger.error("Unhandled Rejection at:", promise, "reason:", reason);
});
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
