FROM node:20-slim

WORKDIR /app

# Install Python 3 and pip
RUN apt-get update && \
    apt-get install -y --no-install-recommends python3 python3-pip python3-venv && \
    rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY backend/python/requirements.txt ./backend/python/requirements.txt
RUN python3 -m pip install --no-cache-dir --break-system-packages -r backend/python/requirements.txt

# Install Node.js backend dependencies
COPY backend/package.json backend/package-lock.json ./backend/
RUN cd backend && npm ci --omit=dev

# Copy application code
COPY backend/ ./backend/
COPY frontend/ ./frontend/

RUN chmod +x backend/start.sh

EXPOSE 8000 8001

CMD ["bash", "backend/start.sh"]
