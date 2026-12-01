FROM node:24-bookworm-slim AS build
WORKDIR /app/web
ENV NEXT_TELEMETRY_DISABLED=1

COPY web/package.json web/package-lock.json ./
RUN npm ci

COPY web/next.config.ts web/tsconfig.json web/tsconfig.pdf-worker.json web/proxy.ts ./
COPY web/app ./app
COPY web/lib ./lib
COPY web/scripts/copy-branding.mjs ./scripts/copy-branding.mjs
COPY static/branding/ /app/static/branding/
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app/web
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=8080 \
    VRAC_DATA_MODE=synthetic-file \
    VRAC_SYNTHETIC_FACULTY_FILE=/fixtures/vrac-amostra-docentes-ce22d45.json \
    VRAC_SYNTHETIC_HISTORY_FILE=/fixtures/vrac-amostra-historico-ce22d45.json \
    VRAC_SYNTHETIC_FUNCTIONS_FILE=/fixtures/vrac-amostra-gratificacoes-ce22d45.json \
    VRAC_SYNTHETIC_WORKLOAD_FILE=/fixtures/vrac-amostra-carga-horaria-ce22d45.json \
    VRAC_SYNTHETIC_STUDENTS_FILE=/fixtures/vrac-amostra-alunos-ce22d45.json

COPY --from=build /app/web/package.json /app/web/next.config.ts ./
COPY --from=build /app/web/.next ./.next
COPY --from=build /app/web/.pdf-worker ./.pdf-worker
COPY --from=build /app/web/node_modules ./node_modules
COPY --from=build /app/web/public ./public

USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/saude').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0"]
