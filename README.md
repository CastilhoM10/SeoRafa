# SeoRafa

Site e sistema de agendamento da Barbearia SeoRafa (Americana/SP).

Documentação completa: [PROJETO_SEORAFA.md](PROJETO_SEORAFA.md).

## Começando

Pré-requisitos: Node 24 LTS, pnpm (`corepack enable`), Docker.

```bash
pnpm install
cp .env.example .env
docker compose -f docker-compose.dev.yml up -d postgres
pnpm --filter api db:migrate   # aplica as migrations
pnpm --filter api db:seed      # dados do site atual (+ serviços [DEV] fora de produção)
pnpm dev          # web em http://localhost:5173 · api em http://localhost:3333
```

## Scripts

| Script           | Faz                       |
| ---------------- | ------------------------- |
| `pnpm dev`       | web + api em modo watch   |
| `pnpm build`     | build de todos os pacotes |
| `pnpm lint`      | ESLint                    |
| `pnpm format`    | Prettier                  |
| `pnpm typecheck` | `tsc --noEmit` em todos   |
| `pnpm test`      | Vitest                    |

## Estrutura

```
apps/web         React + Vite + Tailwind
apps/api         Node + Fastify
packages/shared  schemas Zod, tipos e enums compartilhados
docker/          Dockerfiles, nginx, init do Postgres
docs/            vault Obsidian
```
