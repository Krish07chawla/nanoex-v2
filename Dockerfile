# One image that contains the website and the backend together.

# Step 1: build the React website
FROM node:20-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Step 2: the Python backend, which also serves the built website
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install -r requirements.txt
COPY backend/app ./app
COPY --from=web /web/dist ./static

# run as a normal user, not root
RUN useradd --create-home nanoex && chown -R nanoex /app
USER nanoex

EXPOSE 8000
# --proxy-headers: Render (and most hosts) put HTTPS in front of the app.
# One worker on purpose: the live price loop and WebSocket rooms live in memory.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
