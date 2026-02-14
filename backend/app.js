const express = require("express");
const path = require("path");
const { compoundRouter, initRDKit } = require("./routers/compound");

const app = express();
const PORT = process.env.PORT || 8000;

const FRONTEND_DIR = path.join(__dirname, "..", "frontend");

// CORS: allow requests from any origin (VS Code preview uses a different port)
// Request logging for debugging
app.use((_req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${_req.method} ${_req.url}`);
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  next();
});

app.use("/css", express.static(path.join(FRONTEND_DIR, "css"), { etag: false, lastModified: false, setHeaders: (res) => res.set("Cache-Control", "no-store") }));
app.use("/js", express.static(path.join(FRONTEND_DIR, "js"), { etag: false, lastModified: false, setHeaders: (res) => res.set("Cache-Control", "no-store") }));
app.use("/jsme", express.static(path.join(__dirname, "node_modules", "jsme-editor"), { etag: true, lastModified: true }));

app.use("/api/compound", compoundRouter);

app.get("/", (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

if (require.main === module) {
  initRDKit().then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  });
}

module.exports = { app, initRDKit };
