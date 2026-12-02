FROM node:22-alpine AS dependencies
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS build
COPY . .
ENV DATABASE_URL="file:/tmp/nexus-build.db"
RUN npx prisma generate
RUN npx prisma db push --skip-generate
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
RUN apk add --no-cache libc6-compat openssl \
  && addgroup -S app \
  && adduser -S -G app app \
  && mkdir -p /app/data /app/private_uploads/resumes \
  && chown -R app:app /app
COPY --from=dependencies --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app ./
USER app
EXPOSE 3000
CMD ["sh", "-c", "./node_modules/.bin/prisma db push --skip-generate && npm run start"]
