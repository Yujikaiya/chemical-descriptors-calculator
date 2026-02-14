const express = require("express");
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
  app.use("/api/compound", compoundRouter);
  return app;
}

module.exports = { createTestApp };
