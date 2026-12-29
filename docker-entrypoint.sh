#!/bin/sh
set -e

echo "[api] applying database migrations..."
npx prisma migrate deploy

echo "[api] starting server..."
exec node dist/server.js
