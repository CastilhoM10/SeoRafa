# CLAUDE.md

A fonte única de verdade do projeto é o documento abaixo. Leia-o inteiro antes de qualquer tarefa
(em especial a seção 24, "Instruções para o Claude").

@PROJETO_SEORAFA.md

## Notas de ambiente

- **TypeScript fixado na 6.x**: o typescript-eslint ainda não suporta o TS 7. Atualize quando houver suporte.
- Os pacotes do workspace (`@seorafa/shared`) exportam o código-fonte TS. A API é empacotada com `tsup`
  (que embute o `shared`); o front é compilado pelo Vite.
- O `.env` fica na raiz do repositório; a API o carrega em dev via `--env-file-if-exists`.
- **API em dev usa `node --watch --import tsx`, não `tsx watch`**: no Windows, o `tsx watch` trava na
  inicialização quando roda junto com o Vite pelo `pnpm --parallel` (reproduzido 3/3; `node --watch` 3/3 ok).
- **Portas de dev próprias** (as padrão costumam estar ocupadas por outros projetos locais): web **5180**
  (`strictPort`), API 3333, Postgres **5434** (`POSTGRES_PORT`). O `pnpm dev` roda na **raiz** do repo.
- **Prisma 7**: configuração em `apps/api/prisma.config.ts` (a URL do banco fica lá, não no schema), driver
  adapter `@prisma/adapter-pg`, client gerado em `apps/api/src/generated/prisma` (fora do Git, gerado no
  `postinstall`). Scripts: `pnpm --filter api db:migrate | db:deploy | db:seed | db:studio`.
- Constraints que o Prisma não expressa (extensões, CHECKs, `appointments_no_overlap`) ficam em SQL manual
  no fim da migration. Ao criar migrations novas, use `prisma migrate dev --create-only` e revise o SQL.
- **Testes da API** (Vitest projects): `*.test.ts` = unit (sem I/O); `*.int.test.ts` = integração contra o
  banco `seorafa_test` (o Postgres de dev precisa estar no ar; o global setup roda `migrate deploy` e cada
  teste limpa as tabelas com `resetDb`). Helpers em `apps/api/src/test/db.ts`. Rodar só um tipo:
  `pnpm --filter api test:unit` / `test:int`. O CI sobe um Postgres próprio.
- Serviços recebem dependências por factory (`createXService({ prisma, config, now })`): o relógio injetável
  é o jeito de testar expirações sem esperar.
- **Guardas das rotas** (`apps/api/src/plugins/`): `requireRole('owner')` já autentica (superadmin herda
  owner; ninguém herda barber). Limites de requisição ficam em `RATE_LIMITS` (`rate-limits.ts`); limite por
  usuário = `preHandler: [authenticate, perUserRateLimit(app, 'booking')]`, que soma ao global por IP.
  **Todo método que não é GET exige o header `Origin` = `APP_URL`** (CSRF): nos testes com `inject`, mande
  `headers: { origin: 'http://localhost:5173' }`. Rotas GET nunca podem mudar estado.
- **Rotas do painel do dono**: registre dentro do bloco `/admin` em `app.ts`, que já aplica
  `requireRole('owner')` ao escopo todo. O `admin-guard.int.test.ts` descobre sozinho todas as rotas
  `/api/admin/*` e falha se alguma deixar visitante ou cliente passar. Validação: `parseOrThrow(schema, body)`
  (400 `VALIDATION_ERROR` com `details` por campo); erros do Prisma via `lib/prisma-errors.ts`
  (P2025 → 404, P2002 → 409, P2003 → 409 `IN_USE`). Nos testes, `loginAs(app, prisma, roles)` (em
  `test/http.ts`) devolve um "navegador" já logado e que manda o `Origin`.
- **Rotas do próprio usuário** (`/api/me/*`): registre no bloco `/me` em `app.ts`, que já aplica `authenticate`;
  a posse é checada no serviço (o recurso de outro usuário responde 404, igual a um inexistente).
- **Rotas do barbeiro** (`/api/barber/*`): registradas por `barberAreaRoutes`, que aplica `requireRole('barber')` e
  resolve o cadastro do barbeiro logado em `req.barberId` (conta sem cadastro → 403 `NOT_A_BARBER`). O id do barbeiro
  **nunca** vem da requisição; os schemas de entrada são `.strict()` para recusar um `barberId` no corpo. O
  `guard.int.test.ts` varre todas as rotas `/api/barber/*`. A agenda (`agenda.service.ts`) recebe o escopo explícito
  (`{ barberId }` ou `'all'`), sem valor padrão.
- **Front — componentes base** em `apps/web/src/components/ui` (importe de `@/components/ui`): Button (+ `buttonClasses`
  para links), Card, Input/Textarea/Select (rótulo, dica e erro já ligados por `aria-*`), Modal (`<dialog>` nativo),
  Badge, Skeleton e `toast()` (o `<Toaster />` já está no `App`). Vitrine só em dev: `/_ui`. Texto de erro usa
  `text-danger-text`, nunca `text-danger`. Movimento (scale/translate) vai atrás de `motion-safe:`. Testes do web rodam no
  jsdom com Testing Library (`src/test/setup.ts`).
- **Agendamento**: a corrida entre clientes é resolvida pela constraint `appointments_no_overlap`
  (`isExclusionViolation` → 409 `SLOT_TAKEN`); o limite por cliente usa `pg_advisory_xact_lock` por cliente
  dentro da transação. Não troque por "checar e depois inserir" sem trava.
- **3D da home** (`apps/web/src/features/razor3d`, ADR-009): use sempre `LazyRazor`, nunca importe `RazorStage`
  direto (ele puxa o three e precisa ficar no pacote sob demanda). O `useCan3D` barra reduced-motion, economia de
  dados e falta de WebGL; todo uso precisa de um `fallback` ou de uma tela que funcione sem 3D. Botões com recorte
  (`btn-blade`) vêm do `buttonClasses`; o efeito magnético é o `MagneticLink` (só mouse).
