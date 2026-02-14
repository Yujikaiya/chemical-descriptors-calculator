const { describe, it, before, after, mock } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const fs = require("node:fs");
const path = require("node:path");
const { createTestApp } = require("./helpers/setup");

let app;

before(async () => {
  app = await createTestApp();
});

describe("PubChem access is disabled by default", () => {
  it("backend has no /api/compound/pubchem route", async () => {
    await request(app).get("/api/compound/pubchem").expect(404);
  });

  it("backend has no /api/compound/search-name route", async () => {
    await request(app)
      .get("/api/compound/search-name")
      .query({ name: "ethanol" })
      .expect(404);
  });

  it("backend has no /api/compound/cid route", async () => {
    await request(app)
      .get("/api/compound/cid")
      .query({ cid: "702" })
      .expect(404);
  });

  it("resolve endpoint does not contact PubChem", async () => {
    // Intercept global fetch to detect any external calls
    const originalFetch = global.fetch;
    const fetchCalls = [];
    global.fetch = (...args) => {
      fetchCalls.push(args[0]?.toString() || args[0]);
      return originalFetch(...args);
    };

    try {
      await request(app)
        .get("/api/compound/resolve")
        .query({ smiles: "CCO" })
        .expect(200);

      // Verify no fetch calls went to PubChem
      const pubchemCalls = fetchCalls.filter((url) =>
        url.includes("pubchem.ncbi.nlm.nih.gov")
      );
      assert.equal(
        pubchemCalls.length,
        0,
        `Unexpected PubChem API calls: ${pubchemCalls.join(", ")}`
      );
    } finally {
      global.fetch = originalFetch;
    }
  });

  it("svg endpoint does not contact PubChem", async () => {
    const originalFetch = global.fetch;
    const fetchCalls = [];
    global.fetch = (...args) => {
      fetchCalls.push(args[0]?.toString() || args[0]);
      return originalFetch(...args);
    };

    try {
      await request(app)
        .get("/api/compound/svg")
        .query({ smiles: "CCO" })
        .expect(200);

      const pubchemCalls = fetchCalls.filter((url) =>
        url.includes("pubchem.ncbi.nlm.nih.gov")
      );
      assert.equal(
        pubchemCalls.length,
        0,
        `Unexpected PubChem API calls: ${pubchemCalls.join(", ")}`
      );
    } finally {
      global.fetch = originalFetch;
    }
  });

  it("descriptors proxy only contacts Python backend, not PubChem", async () => {
    const originalFetch = global.fetch;
    const fetchCalls = [];
    global.fetch = (...args) => {
      fetchCalls.push(args[0]?.toString() || args[0]);
      return originalFetch(...args);
    };

    try {
      // Will get 502 since Python is not running, but we can still check
      // that no PubChem calls were made
      await request(app)
        .get("/api/compound/descriptors")
        .query({ smiles: "CCO" });

      const pubchemCalls = fetchCalls.filter((url) =>
        url.includes("pubchem.ncbi.nlm.nih.gov")
      );
      assert.equal(
        pubchemCalls.length,
        0,
        `Unexpected PubChem API calls: ${pubchemCalls.join(", ")}`
      );

      // Verify it only tried to contact localhost (Python API)
      if (fetchCalls.length > 0) {
        assert.ok(
          fetchCalls.every((url) => url.includes("localhost")),
          "All fetch calls should target localhost Python API"
        );
      }
    } finally {
      global.fetch = originalFetch;
    }
  });

  it("local-descriptors proxy only contacts Python backend, not PubChem", async () => {
    const originalFetch = global.fetch;
    const fetchCalls = [];
    global.fetch = (...args) => {
      fetchCalls.push(args[0]?.toString() || args[0]);
      return originalFetch(...args);
    };

    try {
      await request(app)
        .get("/api/compound/local-descriptors")
        .query({ smiles: "CCO" });

      const pubchemCalls = fetchCalls.filter((url) =>
        url.includes("pubchem.ncbi.nlm.nih.gov")
      );
      assert.equal(
        pubchemCalls.length,
        0,
        `Unexpected PubChem API calls: ${pubchemCalls.join(", ")}`
      );

      if (fetchCalls.length > 0) {
        assert.ok(
          fetchCalls.every((url) => url.includes("localhost")),
          "All fetch calls should target localhost Python API"
        );
      }
    } finally {
      global.fetch = originalFetch;
    }
  });
});

describe("No external CDN references in frontend", () => {
  it("frontend app.js does not reference jsme-editor.github.io", () => {
    const appJs = fs.readFileSync(
      path.join(__dirname, "..", "..", "frontend", "js", "app.js"),
      "utf-8"
    );
    assert.ok(
      !appJs.includes("jsme-editor.github.io"),
      "frontend/js/app.js still contains a reference to jsme-editor.github.io CDN"
    );
  });
});
