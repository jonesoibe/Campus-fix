// backend/swagger.js
const swaggerJsdoc = require("swagger-jsdoc");

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "CampusFix API",
      version: "1.0.0",
      description:
        "API documentation for the CampusFix maintenance request system",
    },
    servers: [
      {
        url: process.env.API_URL || "http://localhost:5000",
        description: "Local server",
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: ["./routes/*.js"], // This tells swagger-jsdoc to look for JSDoc comments in all route files
};

const swaggerSpec = swaggerJsdoc(options);
module.exports = swaggerSpec;
