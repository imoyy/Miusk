# syntax=docker/dockerfile:1

FROM eclipse-temurin:21-jdk AS builder

WORKDIR /workspace

COPY gradlew settings.gradle.kts build.gradle.kts gradle.properties ./
COPY gradle ./gradle

RUN sed -i 's/\r$//' gradlew && chmod +x gradlew

COPY src ./src
COPY miusk-tagger ./miusk-tagger

RUN ./gradlew buildFatJar --no-daemon

FROM eclipse-temurin:21-jre-noble AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system miusk \
    && useradd --system --gid miusk --no-create-home miusk \
    && mkdir -p /app /music /data /plugins /cache \
    && chown -R miusk:miusk /app /music /data /plugins /cache

WORKDIR /app

COPY --from=builder --chown=miusk:miusk /workspace/build/libs/miusk.jar /app/miusk.jar

ENV PORT=8080 \
    MIUSK_HOST=0.0.0.0 \
    MIUSK_MUSIC_DIR=/music \
    MIUSK_DATA_DIR=/data \
    MIUSK_PLUGINS_DIR=/plugins \
    MIUSK_CACHE_DIR=/cache \
    MIUSK_CORS_ALLOWED_HOSTS=* \
    MIUSK_CORS_ALLOW_CREDENTIALS=false \
    MIUSK_TRUSTED_PROXIES="" \
    MIUSK_OPENAPI_ENABLED=true \
    MIUSK_DB_URL="" \
    MIUSK_DB_MAX_POOL_SIZE=4 \
    MIUSK_JWT_SECRET="" \
    MIUSK_JWT_ISSUER=miusk \
    MIUSK_JWT_AUDIENCE=miusk-api \
    MIUSK_JWT_REALM=Miusk \
    MIUSK_JWT_TTL_SECONDS=900 \
    MIUSK_REFRESH_TTL_SECONDS=2592000 \
    MIUSK_AUTH_ALLOW_REGISTRATION=true \
    MIUSK_AUTH_BCRYPT_COST=12 \
    MIUSK_SUBSONIC_ENC_KEY="" \
    MIUSK_AUTH_RATE_LIMIT_ENABLED=true \
    MIUSK_AUTH_RATE_LIMIT_MAX=20 \
    MIUSK_AUTH_RATE_LIMIT_WINDOW_SECONDS=60 \
    MIUSK_FFMPEG_PATH=ffmpeg \
    MIUSK_TRANSCODE_CONCURRENCY=2 \
    MIUSK_SCAN_CONCURRENCY=4 \
    MIUSK_SCAN_BATCH_SIZE=150 \
    MIUSK_SCAN_MISSING_GRACE_HOURS=24 \
    MIUSK_ARTIST_SEPARATORS=";||；|| / ||／||、|| feat. || ft. || featuring " \
    MIUSK_ARTIST_SPLIT_WHITELIST="AC/DC||Simon & Garfunkel||Earth, Wind & Fire||Tyler, The Creator||Guns N' Roses||B'z||24/7" \
    LOG_LEVEL=INFO \
    JAVA_OPTS="-XX:MaxRAMPercentage=75.0 -XX:+UseG1GC"

VOLUME ["/music", "/data", "/plugins", "/cache"]

EXPOSE 8080

USER miusk

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD curl -fsS http://127.0.0.1:${PORT}/health || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/miusk.jar"]
