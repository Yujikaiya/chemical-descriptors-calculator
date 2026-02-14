FROM node:20-slim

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

# Install remaining Python dependencies via pip
COPY backend/python/requirements.txt ./backend/python/requirements.txt
RUN pip install --no-cache-dir -r backend/python/requirements.txt

# Install Node.js backend dependencies
COPY backend/package.json backend/package-lock.json ./backend/
RUN cd backend && npm ci --omit=dev

# Copy application code
COPY backend/ ./backend/
COPY frontend/ ./frontend/

RUN chmod +x backend/start.sh

EXPOSE 8000 8001

CMD ["bash", "backend/start.sh"]
