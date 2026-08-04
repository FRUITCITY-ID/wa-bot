# Node 20 sesuai .nvmrc (ABI-nya harus cocok dengan binary better-sqlite3)
FROM node:20-slim

# Build tools untuk kompilasi better-sqlite3 kalau prebuilt binary tidak tersedia
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV NODE_ENV=production

# Copy manifest dulu supaya layer npm ci bisa di-cache
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy source code
COPY . .

# Web server (Railway inject PORT saat runtime)
EXPOSE 3000

CMD ["node", "index.js"]
