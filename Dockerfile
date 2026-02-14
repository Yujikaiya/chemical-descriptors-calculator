# ============================================================
# Stage 1: base — shared runtime (conda + Node.js + prod deps)
# ============================================================
FROM node:20-slim AS base

WORKDIR /app

# Install wget for downloading Miniforge
RUN apt-get update && \
    apt-get install -y --no-install-recommends wget ca-certificates && \
    rm -rf /var/lib/apt/lists/*

# Install Miniforge (provides conda with conda-forge channel)
RUN wget -qO /tmp/miniforge.sh \
      "https://github.com/conda-forge/miniforge/releases/latest/download/Miniforge3-Linux-$(uname -m).sh" && \
    bash /tmp/miniforge.sh -b -p /opt/conda && \
    rm /tmp/miniforge.sh

ENV PATH="/opt/conda/bin:$PATH"

# Install conda packages (xTB and RDKit require native libraries)
RUN conda install -y -c conda-forge python=3.12 xtb-python rdkit && \
    conda clean -afy

# Install Python production dependencies
COPY backend/python/requirements.txt ./backend/python/requirements.txt
RUN pip install --no-cache-dir -r backend/python/requirements.txt

# Install Node.js production dependencies
COPY backend/package.json backend/package-lock.json ./backend/
RUN cd backend && npm ci --omit=dev

# ============================================================
# Stage 2: test — adds dev/test dependencies and test files
# ============================================================
FROM base AS test

# Copy all source code (including tests)
COPY backend/ ./backend/
COPY frontend/ ./frontend/

# Install Python test dependencies
RUN pip install --no-cache-dir -r backend/python/requirements-dev.txt

# Install Node.js dev dependencies (supertest etc.)
RUN cd backend && npm ci

# Run both test suites
RUN cd backend/python && python -m pytest tests/ -v
RUN cd backend && npm test

# ============================================================
# Stage 3: production — slim image with only what's needed
# ============================================================
FROM base AS production

# Copy application code (no test files)
COPY backend/python/app.py ./backend/python/app.py
COPY backend/app.js backend/start.sh ./backend/
COPY backend/routers/ ./backend/routers/
COPY frontend/ ./frontend/

RUN chmod +x backend/start.sh

EXPOSE 8000 8001

CMD ["bash", "backend/start.sh"]
