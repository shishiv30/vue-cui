FROM node:25.6-alpine AS base

# Upgrade Alpine packages to pick up security fixes (e.g. busybox)
RUN apk upgrade --no-cache

WORKDIR /app

# Copy package files
COPY package*.json ./
# npm ci runs it (postinstall), before the source is copied.
COPY scripts/fix-storybook-coverage-reporter.mjs scripts/

# Install dependencies (use ci for reproducible builds; run `npm audit fix` locally to refresh lockfile)
RUN npm ci

# Copy source code. .dockerignore excludes .env* so secrets never enter the image;
# docker-compose passes them at runtime from local env files.
COPY . .

# Container port (passed at build via docker-compose build args from env)
ARG PORT
EXPOSE ${PORT}

# Development: build and run dev server
FROM base AS development
CMD ["npm", "run", "build:dev"]

# Production: build assets at image build time, then run server
FROM base AS production
# Read by the Vite build; empty leaves the maps off.
ARG GOOGLE_MAPS_API_KEY
RUN npm run build:prod
CMD ["npm", "run", "start"]
