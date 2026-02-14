const express = require("express");
const path = require("path");
const { compoundRouter, initRDKit } = require("../../routers/compound");

let initialized = false;

/**
 * Create an Express app with the compound router mounted for testing.
 * Initializes RDKit once across all tests.
 */
async function createTestApp() {
  if (!initialized) {
    await initRDKit();
    initialized = true;
  }

  const app = express();
  app.use("/jsme", express.static(path.join(__dirname, "..", "..", "node_modules", "jsme-editor"), { etag: true, lastModified: true }));
  app.use("/api/compound", compoundRouter);
  return app;
}

module.exports = { createTestApp };
