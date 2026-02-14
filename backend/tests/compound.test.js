const { describe, it, before } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { createTestApp } = require("./helpers/setup");

let app;

before(async () => {
  app = await createTestApp();
});

describe("GET /api/compound/svg", () => {
  it("returns SVG for valid SMILES", async () => {
    const res = await request(app)
      .get("/api/compound/svg")
      .query({ smiles: "CCO" })
      .expect(200);

    assert.ok(res.body.structure_svg);
    assert.ok(res.body.structure_svg.includes("<svg"));
  });

  it("returns 400 for empty SMILES", async () => {
    const res = await request(app)
      .get("/api/compound/svg")
      .query({ smiles: "" })
      .expect(400);

    assert.ok(res.body.detail);
  });

  it("returns 400 for missing SMILES parameter", async () => {
    await request(app).get("/api/compound/svg").expect(400);
  });

  it("returns 400 for invalid SMILES", async () => {
    await request(app)
      .get("/api/compound/svg")
      .query({ smiles: "INVALID_XYZ" })
      .expect(400);
  });

  it("supports addIndices option", async () => {
    const res = await request(app)
      .get("/api/compound/svg")
      .query({ smiles: "CCO", addIndices: "true" })
      .expect(200);

    assert.ok(res.body.structure_svg);
  });
});

describe("GET /api/compound/resolve", () => {
  it("returns canonical SMILES and identifiers", async () => {
    const res = await request(app)
      .get("/api/compound/resolve")
      .query({ smiles: "OCC" })
      .expect(200);

    assert.ok(res.body.canonical_smiles);
    assert.ok(res.body.inchi);
    assert.ok(res.body.inchikey);
    assert.ok(res.body.molecular_formula);
    assert.ok(typeof res.body.molecular_weight === "number");
  });

  it("returns consistent canonical SMILES for equivalent inputs", async () => {
    const res1 = await request(app)
      .get("/api/compound/resolve")
      .query({ smiles: "OCC" })
      .expect(200);

    const res2 = await request(app)
      .get("/api/compound/resolve")
      .query({ smiles: "CCO" })
      .expect(200);

    assert.equal(res1.body.canonical_smiles, res2.body.canonical_smiles);
    assert.equal(res1.body.inchikey, res2.body.inchikey);
  });

  it("returns 400 for empty SMILES", async () => {
    await request(app)
      .get("/api/compound/resolve")
      .query({ smiles: "" })
      .expect(400);
  });

  it("returns 400 for invalid SMILES", async () => {
    await request(app)
      .get("/api/compound/resolve")
      .query({ smiles: "INVALID_XYZ" })
      .expect(400);
  });
});

describe("GET /api/compound/descriptors (proxy)", () => {
  it("returns 400 for missing SMILES", async () => {
    await request(app)
      .get("/api/compound/descriptors")
      .query({ smiles: "" })
      .expect(400);
  });

  it("returns 502 when Python API is unreachable", async () => {
    // The Python backend is not running during Node.js tests,
    // so the proxy should return 502
    const res = await request(app)
      .get("/api/compound/descriptors")
      .query({ smiles: "CCO" })
      .expect(502);

    assert.ok(res.body.detail);
  });
});

describe("GET /jsme/jsme.nocache.js (JSME static serving)", () => {
  it("returns 200 for jsme.nocache.js", async () => {
    const res = await request(app)
      .get("/jsme/jsme.nocache.js")
      .expect(200);

    assert.ok(
      res.headers["content-type"].includes("javascript"),
      `Expected JavaScript content-type, got: ${res.headers["content-type"]}`
    );
  });
});

describe("GET /api/compound/local-descriptors (proxy)", () => {
  it("returns 400 for missing SMILES", async () => {
    await request(app)
      .get("/api/compound/local-descriptors")
      .query({ smiles: "" })
      .expect(400);
  });

  it("returns 502 when Python API is unreachable", async () => {
    const res = await request(app)
      .get("/api/compound/local-descriptors")
      .query({ smiles: "CCO" })
      .expect(502);

    assert.ok(res.body.detail);
  });
});
