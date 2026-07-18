require("dotenv").config();
const fs = require("fs");
const swaggerSpec = require("./swagger");
fs.writeFileSync("./api-spec.json", JSON.stringify(swaggerSpec, null, 2));
console.log("Spec written to api-spec.json");
