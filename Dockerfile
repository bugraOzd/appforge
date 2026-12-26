# The app with accounts. `api` and `web` are for development (compose.yaml). `migrate`,
# `api-production` and `web-production` are for deployments (compose.production.yaml).
FROM node:26-alpine AS base
WORKDIR /repo
RUN chown node:node /repo
USER node
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node api/package.json api/

FROM base AS api
RUN npm ci --workspace api
COPY --chown=node:node api api
WORKDIR /repo/api
# The second command downloads the engine for migrations, so that a start needs no network.
RUN npm run db:generate && npx prisma version
# Applying migrations and seeding change nothing when there is nothing new. The seed needs the build.
CMD ["sh", "-c", "npm run db:deploy && npm run build && npm run db:seed && exec npm run dev"]

FROM base AS web
RUN npm ci --workspaces=false
COPY --chown=node:node index.html vite.config.ts tsconfig.json tsconfig.app.json ./
COPY --chown=node:node public public
COPY --chown=node:node src src
ENV VITE_ACCOUNTS=true
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--strictPort"]

# Runs once per deployment.
FROM api AS migrate
RUN npm run build
CMD ["sh", "-c", "npm run db:deploy && npm run db:seed"]

FROM base AS api-dependencies
RUN npm ci --workspace api --omit=dev

FROM node:26-alpine AS api-production
ENV NODE_ENV=production
WORKDIR /repo/api
# Owned by root, so the process cannot change its own code.
COPY --from=api-dependencies --chown=root:root /repo /repo
COPY --from=migrate --chown=root:root /repo/api/dist dist
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]

FROM web AS web-build
# CI checks the types, so this only builds.
RUN npx vite build

FROM nginxinc/nginx-unprivileged:1.30-alpine AS web-production
# Provides NGINX_LOCAL_RESOLVERS to the template.
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
ENV API_HOST=api:3000
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=web-build /repo/dist /usr/share/nginx/html
EXPOSE 8080
