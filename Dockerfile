# Build stage
FROM node:24.12.0 AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies (including dev dependencies for build)
RUN npm ci

# Copy source code
COPY . .

# Build the application
RUN npx vite build
# Production stage
FROM node:24.12.0-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install production dependencies + vite (needed for preview command)
RUN npm ci --only=production && \
    npm install vite --save-dev && \
    npm cache clean --force

# Copy built application from builder stage
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public
COPY --from=builder /app/index.html ./

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 && \
    chown -R nodejs:nodejs /app

USER nodejs

EXPOSE 4173

CMD ["npm", "run", "preview", "--", "--host"]