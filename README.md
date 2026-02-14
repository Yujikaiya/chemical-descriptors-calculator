# Chemical Structure Viewer

> **Note:** This application was developed with AI assistance (Claude). Unit tests for individual API endpoints and core functions are in place, but end-to-end testing across the full stack (frontend + Node.js + Python) has not yet been performed. Please use at your own discretion and verify results independently before relying on them for research or production purposes.

A web application for viewing chemical structures and computing molecular descriptors from SMILES strings.

## Features

- **Structure Visualization** -- SVG rendering of 2D molecular structures via RDKit.js
- **Compound Resolution** -- Canonical SMILES, InChI, InChIKey, molecular formula, and molecular weight
- **Global Descriptors** -- SASA (area/volume) and dispersion interaction (P_int) via Morfeus
- **Local Descriptors** -- Per-atom (SASA, dispersion, buried volume) and per-bond (Sterimol L/B1/B5) properties
- **Partial Charges & Fukui Functions** -- GFN2-xTB quantum-chemical charges with Gasteiger fallback
- **PubChem Integration** -- Optional lookup (disabled by default to prevent external data transmission)
- **Structure Editor** -- JSME-based 2D structure drawing

## Architecture

```
frontend/          HTML/CSS/JS (served by Node.js)
backend/
  app.js           Node.js (Express) -- port 8000
  routers/
    compound.js    SVG, resolve, descriptor proxy endpoints
  python/
    app.py         Python (FastAPI/uvicorn) -- port 8001
```

The Node.js server serves the frontend and handles SMILES resolution/SVG generation with RDKit.js. Descriptor computation requests are proxied to the Python FastAPI backend, which uses RDKit, Morfeus, and xTB.

## Getting Started

### Prerequisites

- Docker

### Build & Run (Production)

```bash
docker build --target production -t chemviewer .
docker run -p 8000:8000 -p 8001:8001 chemviewer
```

Open http://localhost:8000 in your browser.

### Build & Run (Test)

The `test` stage runs all unit tests during the Docker build. If any test fails, the build stops.

```bash
docker build --target test -t chemviewer:test .
```

To launch the test image as a running container:

```bash
docker run -p 8000:8000 -p 8001:8001 chemviewer:test bash backend/start.sh
```

## API Reference

All endpoints are served from the Node.js backend on port 8000.

### `GET /api/compound/svg`

Render a 2D structure as SVG.

```bash
curl "http://localhost:8000/api/compound/svg?smiles=CCO"
```

```json
{ "structure_svg": "<svg ...>...</svg>" }
```

| Parameter    | Description                  |
|-------------|------------------------------|
| `smiles`    | SMILES string (required)     |
| `addIndices`| `"true"` to show atom indices|
| `highlight` | Atom index to highlight      |

### `GET /api/compound/resolve`

Normalize a SMILES string and return molecular identifiers.

```bash
curl "http://localhost:8000/api/compound/resolve?smiles=OCC"
```

```json
{
  "canonical_smiles": "CCO",
  "inchi": "InChI=1S/C2H6O/c1-2-3/h3H,2H2,1H3",
  "inchikey": "LFQSCWFLJHTTHZ-UHFFFAOYSA-N",
  "molecular_formula": "C2H6O",
  "molecular_weight": 46.069
}
```

### `GET /api/compound/descriptors`

Compute global molecular descriptors (SASA, dispersion).

```bash
curl "http://localhost:8000/api/compound/descriptors?smiles=CCO"
```

```json
{
  "smiles": "CCO",
  "descriptors": {
    "sasa_area": 167.16,
    "sasa_volume": 122.86,
    "p_int": 7.55
  }
}
```

### `GET /api/compound/local-descriptors`

Compute per-atom and per-bond descriptors including charges and Fukui functions.

```bash
curl "http://localhost:8000/api/compound/local-descriptors?smiles=CCO"
```

```json
{
  "smiles": "CCO",
  "charge_method": "GFN2-xTB",
  "xtb_available": true,
  "atoms": [
    {
      "index": 0, "element": "C",
      "sasa_area": 12.34, "disp_area": 5.67,
      "p_int": 1.23, "p_min": 0.45, "p_max": 2.01,
      "buried_volume": 30.5, "free_volume": 69.5,
      "fraction_buried_volume": 0.305,
      "charge": -0.1234,
      "fukui_plus": 0.05, "fukui_minus": 0.03, "fukui_radical": 0.04
    }
  ],
  "bonds": [
    {
      "atom1": 0, "atom2": 1,
      "element1": "C", "element2": "C",
      "L": 5.12, "B1": 1.85, "B5": 3.21
    }
  ]
}
```

## Running Tests Locally

### Python

```bash
cd backend/python
pip install -r requirements-dev.txt
python -m pytest tests/ -v
```

### Node.js

```bash
cd backend
npm install
npm test
```

## Tech Stack

| Layer    | Technology                                  |
|----------|---------------------------------------------|
| Frontend | Vanilla HTML/CSS/JS, JSME editor            |
| Backend  | Node.js 20 (Express 5), Python 3.12 (FastAPI) |
| Chemistry| RDKit, RDKit.js, Morfeus, xTB (GFN2-xTB)   |
| Testing  | pytest + httpx (Python), node:test + supertest (Node.js) |
| Container| Docker (multi-stage build)                  |

## License

ISC
