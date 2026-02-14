#!/bin/bash
set -e

# Start Python FastAPI server in the background
echo "Starting Python FastAPI server on port 8001..."
cd /app/backend/python
uvicorn app:app --host 0.0.0.0 --port 8001 &
PYTHON_PID=$!

# Start Node.js server in the foreground
echo "Starting Node.js server on port 8000..."
cd /app
node backend/app.js &
NODE_PID=$!

# Wait for either process to exit
trap "kill $PYTHON_PID $NODE_PID 2>/dev/null; exit" SIGTERM SIGINT

wait -n
kill $PYTHON_PID $NODE_PID 2>/dev/null
