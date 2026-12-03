# Octo Rewind: Python's standard library and three static files, so the image builds in
# seconds on any machine (nothing is compiled).
FROM python:3.12.8-alpine3.21

# Time zones, so TZ=Europe/Athens puts plays on the right local day and hour.
RUN apk add --no-cache tzdata \
    && adduser -D -H -u 10001 rewind \
    && mkdir -p /data && chown rewind /data

WORKDIR /app
COPY app.py ./
COPY static ./static

USER rewind
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PORT=8080 LISTENING_DIR=/listening CACHE_FILE=/data/deezer-cache.json
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["python", "app.py"]
