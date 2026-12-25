# SeoRafa — Documento do Projeto

> **Status:** em desenvolvimento (fase 1) · **Atualizado:** 2026-12-24
> **Equipe:** Matheus Castilho (Castilho Solutions), desenvolvedor único
> **Cliente:** Barbearia SeoRafa — R. São Paulo, 116, Vila Belvedere, Americana/SP
>
> Este arquivo é a **fonte única de verdade** do projeto. Coloque-o na raiz do repositório.
> Para o Claude Code ler automaticamente, salve uma cópia (ou um link) como `CLAUDE.md`.
> O detalhamento e as decisões ficam no vault Obsidian em `docs/`.

---

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Escopo por fase](#2-escopo-por-fase)
3. [Perfis e permissões](#3-perfis-e-permissões)
4. [Regras de negócio](#4-regras-de-negócio)
5. [Arquitetura](#5-arquitetura)
6. [Stack](#6-stack)
7. [Estrutura do repositório](#7-estrutura-do-repositório)
8. [Modelo de dados](#8-modelo-de-dados)
9. [API](#9-api)
10. [Autenticação e sessões](#10-autenticação-e-sessões)
11. [Segurança](#11-segurança)
12. [Frontend](#12-frontend)
13. [Identidade visual](#13-identidade-visual)
14. [Tela de abertura (tesoura 3D)](#14-tela-de-abertura-tesoura-3d)
15. [Galeria e Supabase Storage](#15-galeria-e-supabase-storage)
16. [Infraestrutura e deploy](#16-infraestrutura-e-deploy)
17. [Variáveis de ambiente](#17-variáveis-de-ambiente)
18. [Ambiente de desenvolvimento](#18-ambiente-de-desenvolvimento)
19. [Convenções de código e Git](#19-convenções-de-código-e-git)
20. [Testes](#20-testes)
21. [Plano de implementação (checklist)](#21-plano-de-implementação-checklist)
22. [Decisões registradas (ADRs)](#22-decisões-registradas-adrs)
23. [Pendências](#23-pendências)
24. [Instruções para o Claude](#24-instruções-para-o-claude)

---

## 1. Visão geral

Nova versão do site da barbearia **SeoRafa**. A versão atual é estática (HTML/CSS/JS no GitHub Pages:
https://castilhom10.github.io/Seo_Rafa/, repositório `castilhom10/Seo_Rafa`) e não tem agendamento.

### Objetivos
1. **Agendamento online**: o cliente escolhe serviço → barbeiro → dia → horário.
2. **Login só com Google**: não existe cadastro com senha.
3. **Painel do dono**: serviços, barbeiros, horários, bloqueios, feriados, galeria, avaliações, textos.
4. **Área do barbeiro**: cada barbeiro vê e gerencia só a própria agenda.
5. **Avaliações reais** com aprovação do dono.
6. **Segurança como prioridade**: sessões revogáveis, limite de dispositivos, logs de acesso com IP e geolocalização.
7. **Rápido**: hoje as imagens somam 8 MB; a meta é ficar abaixo de 1 MB.
8. **Tela de abertura** com uma tesoura 3D que corta a tela e revela o site.

### Dados da barbearia (migrar do site atual)
| Campo | Valor |
|---|---|
| Nome | SeoRafa |
| Endereço | R. São Paulo, 116 - Vila Belvedere, Americana - SP, 13473-150 |
| Maps | https://maps.app.goo.gl/93eMTaTEA6eHGNwr8 |
| Telefone | (19) 99353-3123 |
| Instagram | @seorafabarbearia |
| Horário | Ter–Sex 09h–19h · Sáb 08h–17h · Dom/Seg fechado |
| Barbeiros | Pardal (@rafa_lopes019), Miguel (@miguelmsvn), João (@joaovitorignacio_) |
| Rodapé | "Designed por Castilho Solutions" → https://castilhosolutions.cloud (o site atual aponta para `.com`, que está errado) |

Textos de boas-vindas e da história: copiar do `index.html` do repositório antigo.

---

## 2. Escopo por fase

| Fase | Nome | Entregas |
|---|---|---|
| **0** | Fundação | Monorepo, lint/CI, Docker, nginx + SSL, projetos no Google Cloud e no Supabase |
| **1** | MVP | Site público em React, login Google, base de segurança, agendamento, agenda pública, área do barbeiro, painel do dono (agenda + cadastros + regras), "Adicionar ao Google Agenda" + `.ics`, política de privacidade, exclusão de conta |
| **2** | Conteúdo e visual | Galeria via Supabase, avaliações com moderação, edição de textos e seções, **tela de abertura 3D** |
| **3** | Segurança avançada e extras | Limite de dispositivos, "Meus dispositivos", 2FA TOTP do superadmin, logs de acesso com IP + geo (GeoLite2), alertas, auditoria, sincronização com o Google Agenda do dono, lembretes, relatórios |

**Fora do escopo por enquanto:** pagamento online, punição automática por falta, app mobile nativo, criação de eventos na agenda Google do cliente (exige a verificação do Google; ver ADR-003).

---

## 3. Perfis e permissões

| Papel (código) | Nome na UI | Como obtém |
|---|---|---|
| — | Visitante | Sem login |
| `client` | Cliente | Automático no 1º login |
| `barber` | Barbeiro | O dono vincula o usuário a um cadastro de barbeiro |
| `owner` | Dono | Atribuído por um superadmin |
| `superadmin` | Administrador do sistema | E-mail na allowlist `SUPERADMIN_EMAILS` (nunca atribuível pela UI) |

Um usuário pode ter vários papéis (ex.: o dono também é barbeiro).

| Ação | Visitante | Cliente | Barbeiro | Dono | Superadmin |
|---|:-:|:-:|:-:|:-:|:-:|
| Ver site, galeria, avaliações aprovadas | ✅ | ✅ | ✅ | ✅ | ✅ |
| Ver agenda pública (só livre/ocupado) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Agendar para si | ❌ | ✅ | ✅ | ✅ | ✅ |
| Cancelar o próprio agendamento (≥ 24h antes) | ❌ | ✅ | ✅ | ✅ | ✅ |
| Ver dados do cliente num agendamento | ❌ | só o próprio | só da própria agenda | ✅ | ✅ |
| Bloquear horários | ❌ | ❌ | só os próprios | ✅ | ✅ |
| Marcar concluído / não compareceu | ❌ | ❌ | só os próprios | ✅ | ✅ |
| Avaliar | ❌ | ✅ | ✅ | ✅ | ✅ |
| Moderar avaliações | ❌ | ❌ | ❌ | ✅ | ✅ |
| Galeria, textos, seções | ❌ | ❌ | ❌ | ✅ | ✅ |
| Serviços, barbeiros, expediente, feriados, regras | ❌ | ❌ | ❌ | ✅ | ✅ |
| Vincular barbeiro a um usuário | ❌ | ❌ | ❌ | ✅ | ✅ |
| Atribuir o papel de dono, bloquear usuários | ❌ | ❌ | ❌ | ❌ | ✅ |
| Sessões de todos, logs de acesso, auditoria | ❌ | ❌ | ❌ | ❌ | ✅ |
| Ver/encerrar os próprios dispositivos (fase 3) | ❌ | ✅ | ✅ | ✅ | ✅ |

> **Toda checagem de permissão é feita no backend.** O frontend só esconde elementos.

---

## 4. Regras de negócio

### 4.1 Agendamento
| Regra | Valor padrão | Configurável (`settings`) |
|---|---|---|
| Escolha de barbeiro | **Obrigatória** (sem "qualquer um") | — |
| Cancelamento pelo cliente | Até **24h antes** do início | `booking.cancel_min_hours = 24` |
| Antecedência mínima para agendar | 60 min | `booking.min_advance_minutes` |
| Janela máxima | 30 dias | `booking.max_days_ahead` |
| Agendamentos futuros ativos por cliente | 2 | `booking.max_active_per_client` |
| Intervalo entre slots | 15 min | `booking.slot_step_minutes` |
| Confirmação | Automática | `booking.auto_confirm = true` |
| Feriados | Fechado (cadastro em `closed_days`) | — |
| Almoço | Não é fixo → bloqueio recorrente ou avulso | — |
| Falta | Só registra `no_show` (sem punição por enquanto) | — |

### 4.2 Status do agendamento
```
confirmed ──► completed
    │   ├───► no_show
    │   ├───► cancelled_by_client   (só se faltar ≥ cancel_min_hours)
    │   └───► cancelled_by_shop
(pending só existe se auto_confirm = false)
```
Toda transição grava uma linha em `appointment_events`.

### 4.3 Cálculo de horários livres
Para (barbeiro, serviço, data):
1. Se a data está em `closed_days` → nenhum horário.
2. Pegar as faixas de `working_hours` do barbeiro naquele dia da semana (fuso `America/Sao_Paulo`).
3. Subtrair `recurring_blocks` válidos naquela data e `time_blocks` que se sobrepõem (do barbeiro ou da barbearia inteira, `barber_id = null`).
4. Subtrair os agendamentos com status `pending | confirmed | completed | no_show`.
5. Gerar slots a cada `slot_step_minutes` onde **[início, início + duração do serviço)** cabe inteiro numa faixa livre.
6. Remover os slots antes de `agora + min_advance_minutes` e depois de `hoje + max_days_ahead`.
7. Verificar se o barbeiro faz o serviço (`barber_services`).

Implementar como **função pura** em `packages/shared` ou `apps/api/src/modules/booking/availability.ts`, **com testes unitários**.

### 4.4 Criação de agendamento (servidor)
1. Validar o input (Zod).
2. Recalcular a disponibilidade no servidor (nunca confiar no front).
3. Checar o limite de agendamentos ativos do cliente.
4. Inserir dentro de uma transação. A **exclusion constraint** do Postgres impede a sobreposição mesmo com requisições concorrentes. Em caso de violação → `409 SLOT_TAKEN`.
5. Salvar um snapshot de `service_name`, `price_cents` e `duration_min` no agendamento.

### 4.5 Agenda pública
O endpoint público devolve **somente** `{ barberId, startsAt, endsAt }` dos intervalos ocupados (agendamentos + bloqueios fundidos). **Nunca** devolve cliente, serviço ou motivo do bloqueio.

### 4.6 Avaliações
- Só usuário logado; nota inteira de 1 a 5 + texto (10–1000 caracteres).
- Entra como `pending` e aparece só como `approved`. O dono pode `hide` e responder.
- Se o autor editar, volta para `pending`.
- Limite: 1 avaliação por usuário (editável). *A decidir:* exigir um atendimento `completed`.

---

## 5. Arquitetura

```
                       ┌──────────────── VPS (Docker) ────────────────┐
Navegador ──HTTPS──►   │ nginx (host) — SSL, proxy, X-Real-IP         │
                       │   ├─ /        → web  (React build estático)  │
                       │   └─ /api/*   → api  (Node + Fastify)        │
                       │                     │                        │
                       │               postgres (rede interna)        │
                       │               GeoLite2 .mmdb (fase 3)        │
                       └─────────────────────┼────────────────────────┘
                                             │ service key (só backend)
                                             ▼
                                   Supabase Storage (buckets)
                                   Google OAuth
Navegador ── imagens públicas ──►  Supabase Storage (URL pública)
```

**Princípios**
1. **Postgres na VPS guarda todos os dados.** O Supabase é usado **só para o Storage** das imagens.
2. **Só o backend fala com o Supabase** (service key). Sem Supabase Auth.
3. Autenticação 100% na API (Google OAuth → sessão própria).
4. Datas em UTC no banco (`timestamptz`); exibição em `America/Sao_Paulo`.
5. Toda regra de negócio fica no backend; o front é apresentação.

---

## 6. Stack

> Os itens marcados com 🔸 são o **padrão sugerido**. Podem ser trocados antes de começar; se trocar, registre um ADR.

| Camada | Tecnologia |
|---|---|
| Gerenciador / monorepo | **pnpm workspaces** 🔸 |
| Linguagem | **TypeScript** (strict) em todo o projeto |
| Frontend | **React + Vite** |
| Roteamento | React Router 🔸 |
| Dados no front | **TanStack Query** |
| Formulários | React Hook Form + Zod resolver 🔸 |
| Estilo | **Tailwind CSS** 🔸 (tokens em CSS variables) |
| Animação | Motion (Framer Motion) |
| Ícones | lucide-react |
| Lightbox | yet-another-react-lightbox |
| 3D (fase 2) | three + @react-three/fiber + @react-three/drei |
| Datas | date-fns + date-fns-tz 🔸 |
| Backend | **Node.js LTS + Fastify** 🔸 |
| Plugins Fastify | @fastify/cookie, @fastify/helmet, @fastify/cors, @fastify/rate-limit, @fastify/multipart |
| Validação | **Zod** (schemas compartilhados em `packages/shared`) |
| ORM | **Prisma** 🔸 (as constraints especiais vão em migration SQL manual) |
| Banco | **PostgreSQL** (com a extensão `btree_gist`) |
| OAuth Google | `arctic` 🔸 ou `google-auth-library` |
| Imagens | sharp |
| Storage | @supabase/supabase-js (só na API) |
| Geo IP (fase 3) | @maxmind/geoip2-node + GeoLite2-City.mmdb |
| 2FA (fase 3) | otplib 🔸 |
| Logs | pino (nativo do Fastify) |
| Testes | **Vitest** (unit/integração), Playwright 🔸 (e2e) |
| Qualidade | ESLint + Prettier + husky + lint-staged |
| CI | GitHub Actions |
| Infra | Docker + docker compose, nginx (host), certbot |
| Documentação | Obsidian (vault em `docs/`) |

---

## 7. Estrutura do repositório

```
seorafa/
├── apps/
│   ├── web/                        # React (Vite)
│   │   ├── public/
│   │   ├── src/
│   │   │   ├── app/                # providers, router, layout raiz
│   │   │   ├── pages/              # rotas (public/, account/, barber/, admin/, super/)
│   │   │   ├── features/           # booking/, auth/, reviews/, gallery/, intro/ ...
│   │   │   ├── components/ui/      # botão, card, input, modal, toast...
│   │   │   ├── lib/                # api client, formatters, hooks
│   │   │   └── styles/             # tokens.css, globals.css
│   │   ├── index.html
│   │   └── vite.config.ts
│   └── api/                        # Node (Fastify)
│       ├── prisma/
│       │   ├── schema.prisma
│       │   ├── migrations/
│       │   └── seed.ts             # dados do site atual
│       └── src/
│           ├── server.ts           # bootstrap
│           ├── app.ts              # registro de plugins/rotas
│           ├── config/env.ts       # validação das envs com Zod
│           ├── plugins/            # auth, rbac, rate-limit, errors, prisma
│           ├── modules/
│           │   ├── auth/
│           │   ├── users/
│           │   ├── barbers/
│           │   ├── services/
│           │   ├── schedule/       # working hours, blocks, closed days
│           │   ├── booking/        # availability, appointments, ics
│           │   ├── reviews/
│           │   ├── media/
│           │   ├── content/        # textos, seções, settings
│           │   └── security/       # sessions, access logs, audit (fase 3)
│           └── lib/                # crypto, time, supabase, geoip
├── packages/
│   └── shared/                     # schemas Zod, tipos, enums, availability (pura)
├── docker/
│   ├── web.Dockerfile
│   ├── api.Dockerfile
│   └── nginx/seorafa.conf          # exemplo para o nginx do host
├── docs/                           # vault Obsidian
├── .github/workflows/ci.yml
├── docker-compose.yml              # produção
├── docker-compose.dev.yml          # dev (postgres + api com hot reload)
├── .env.example
├── CLAUDE.md                       # = este arquivo (ou um link para ele)
├── package.json
└── pnpm-workspace.yaml
```

Módulo da API (padrão): `routes.ts` (rotas + schemas) → `service.ts` (regras) → acesso ao Prisma. Sem lógica de negócio dentro das rotas.

---

## 8. Modelo de dados

Convenções: tabelas e colunas em **inglês, snake_case**; IDs `uuid` (default `gen_random_uuid()`); `created_at`/`updated_at` em todas as tabelas; datas `timestamptz`; dinheiro em **centavos (int)**.

### 8.1 Enums
```
role:               client | barber | owner | superadmin
appointment_status: pending | confirmed | completed | no_show | cancelled_by_client | cancelled_by_shop
review_status:      pending | approved | hidden
media_kind:         gallery | team | site
```

### 8.2 Tabelas — Fase 1

**users**
| coluna | tipo | notas |
|---|---|---|
| id | uuid PK | |
| google_sub | text UNIQUE NOT NULL | identificador estável do Google |
| email | citext UNIQUE NOT NULL | |
| name | text NOT NULL | |
| avatar_url | text | |
| phone | text | opcional, informado pelo cliente |
| is_blocked | bool default false | |
| deleted_at | timestamptz | exclusão lógica → anonimizar os dados pessoais |
| last_login_at | timestamptz | |

**user_roles** — PK (`user_id`, `role`); `user_id` FK → users ON DELETE CASCADE.

**sessions**
| coluna | tipo | notas |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK | |
| family_id | uuid | agrupa as rotações de um mesmo login |
| access_hash | text UNIQUE | SHA-256 do access token |
| refresh_hash | text UNIQUE | SHA-256 do refresh token atual |
| access_expires_at | timestamptz | ~15 min |
| refresh_expires_at | timestamptz | ~30 dias |
| user_agent | text | |
| device_label | text | ex.: "Chrome · Windows" |
| ip | inet | |
| geo_city / geo_region / geo_country | text | fase 3 |
| last_seen_at | timestamptz | |
| revoked_at | timestamptz | |
| revoked_reason | text | logout, reuse_detected, device_limit, admin, blocked |

**refresh_token_history** — (`refresh_hash` PK, `family_id`, `used_at`): detecta o **reuso** de um refresh já rotacionado.

**barbers**
| coluna | tipo | notas |
|---|---|---|
| id | uuid PK | |
| user_id | uuid UNIQUE NULL FK | conta Google vinculada |
| name | text | |
| slug | text UNIQUE | |
| bio | text | |
| instagram | text | |
| photo_media_id | uuid FK → media | fase 2 (no MVP: `photo_url`) |
| display_order | int | |
| active | bool | |

**services** — id, name, description, `price_cents` int, `duration_min` int (CHECK > 0), display_order, active.

**barber_services** — PK (`barber_id`, `service_id`).

**working_hours** — id, barber_id, `weekday` smallint (0=dom … 6=sáb), `start_time` time, `end_time` time. Mais de uma faixa por dia é permitida. CHECK `end_time > start_time`.

**recurring_blocks** — id, barber_id (NULL = todos), weekday, start_time, end_time, `valid_from` date, `valid_until` date NULL, reason. *(ex.: almoço toda terça)*

**time_blocks** — id, barber_id (NULL = barbearia inteira), `starts_at`, `ends_at`, reason, created_by.

**closed_days** — `date` PK, reason. *(feriados e dias fechados)*

**appointments**
| coluna | tipo | notas |
|---|---|---|
| id | uuid PK | |
| client_id | uuid FK → users | |
| barber_id | uuid FK → barbers | |
| service_id | uuid FK → services | |
| service_name | text | snapshot |
| price_cents | int | snapshot |
| duration_min | int | snapshot |
| starts_at | timestamptz | |
| ends_at | timestamptz | |
| status | appointment_status | |
| client_note | text | opcional |
| cancelled_at | timestamptz | |
| cancelled_by | uuid FK → users | |

Constraint (migration SQL manual):
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE appointments ADD CONSTRAINT appointments_no_overlap
  EXCLUDE USING gist (
    barber_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status IN ('pending','confirmed','completed','no_show'));
```
Índices: `(barber_id, starts_at)`, `(client_id, starts_at)`, `(status)`.

**appointment_events** — id, appointment_id, from_status, to_status, actor_id, created_at.

**settings** — `key` text PK, `value` jsonb. *(regras de agendamento, limites, retenção)*

**site_content** — `key` text PK, `value` jsonb. *(boas-vindas, história, contato, redes, seções ligadas e a ordem delas)*

### 8.3 Tabelas — Fase 2
**reviews** — id, user_id (UNIQUE), appointment_id NULL, `rating` smallint CHECK 1..5, text, status, reply_text, replied_by, replied_at, moderated_by, moderated_at.

**media** — id, kind, bucket, `path`, `public_url`, `variants` jsonb (`{ "400": url, "800": url, "1600": url }`), width, height, alt, caption, display_order, visible, created_by.

### 8.4 Tabelas — Fase 3
**access_logs** — id, user_id NULL, event (`login_success`, `login_failed`, `refresh`, `refresh_reuse`, `logout`, `session_revoked`, `admin_access`...), ip inet, geo_city, geo_region, geo_country, user_agent, created_at. Índices: `(created_at)`, `(user_id, created_at)`, `(ip)`.

**audit_logs** — id, actor_id, action (ex.: `review.approve`, `service.update`), entity, entity_id, `before` jsonb, `after` jsonb, ip, created_at.

**user_totp** — user_id PK, `secret_encrypted`, enabled_at, `recovery_codes_hash` text[].

**security_alerts** — id, type, user_id NULL, ip, details jsonb, created_at, acknowledged_by, acknowledged_at.

### 8.5 Seed (dados do site atual)
- 3 barbeiros (Pardal, Miguel, João) com Instagram
- Expediente Ter–Sex 09–19, Sáb 08–17 para os três
- `site_content`: boas-vindas, história, endereço, telefone, Instagram, link do Maps
- `settings`: valores padrão da seção 4.1
- Serviços: **nenhum** (o dono cadastra). Em dev, usar serviços fictícios marcados como `[DEV]`.

---

## 9. API

Base: `/api`. JSON. Datas em ISO 8601 (UTC). Paginação: `?page=&pageSize=` (máx. 100).
Erro padrão: `{ "error": { "code": "SLOT_TAKEN", "message": "Horário indisponível" } }`.

### 9.1 Auth — `/api/auth`
| Método | Rota | Descrição |
|---|---|---|
| GET | `/google` | Inicia o OAuth (gera state + PKCE em cookie temporário) e redireciona |
| GET | `/google/callback` | Valida, cria/atualiza o usuário, cria a sessão, seta os cookies e redireciona para `returnTo` |
| POST | `/refresh` | Rotaciona os tokens |
| POST | `/logout` | Revoga a sessão atual |
| GET | `/me` | Usuário atual + papéis (ou 401) |

### 9.2 Público — `/api/public`
| Método | Rota | Descrição |
|---|---|---|
| GET | `/content` | Textos, contatos e seções ativas |
| GET | `/barbers` | Barbeiros ativos (+ serviços) |
| GET | `/services` | Serviços ativos |
| GET | `/availability?barberId&serviceId&date` | Slots livres |
| GET | `/schedule?from&to&barberId?` | **Agenda pública**: só intervalos ocupados |
| GET | `/reviews` | Avaliações aprovadas + média |
| GET | `/gallery` | Mídia visível (fase 2) |

### 9.3 Conta — `/api/me` (cliente+)
| Método | Rota | Descrição |
|---|---|---|
| PATCH | `/` | Atualiza nome/telefone |
| DELETE | `/` | Exclui a conta (anonimiza e revoga as sessões) |
| GET | `/appointments` | Meus agendamentos |
| POST | `/appointments` | Criar `{ barberId, serviceId, startsAt, note? }` |
| POST | `/appointments/:id/cancel` | Cancelar (regra das 24h) |
| GET | `/appointments/:id/ics` | Baixar o `.ics` (UTC, lembrete 1h antes; cancelado vem com `STATUS:CANCELLED`) |
| GET/PUT/DELETE | `/review` | Minha avaliação (fase 2) |
| GET | `/sessions` | Meus dispositivos (fase 3) |
| DELETE | `/sessions/:id` | Encerrar um dispositivo (fase 3) |

### 9.4 Barbeiro — `/api/barber`
| Método | Rota | Descrição |
|---|---|---|
| GET/PATCH | `/profile` | Meu cadastro; o barbeiro altera só a própria foto |
| GET | `/appointments?from&to` | Minha agenda (com nome e telefone do cliente; até 31 dias) |
| POST | `/appointments/:id/status` | `completed` / `no_show`, só depois do horário de início (corrigível entre os dois) |
| GET/POST/DELETE | `/blocks` | Meus bloqueios avulsos |
| GET/POST/DELETE | `/recurring-blocks` | Meus bloqueios recorrentes |

### 9.5 Dono — `/api/admin`
| Recurso | Rotas |
|---|---|
| Agenda | `GET /appointments?from&to&barberId?&status?` (até 31 dias, com os dados do cliente), `POST /appointments/:id/status` (mesmas regras do barbeiro), `POST /appointments/:id/cancel` (→ `cancelled_by_shop`, sem a regra das 24h; só pendente/confirmado) |
| Serviços | CRUD `/services` |
| Barbeiros | CRUD `/barbers`, `PUT /barbers/:id/services`, `PUT /barbers/:id/working-hours`, `PUT /barbers/:id/user` (vincular conta) |
| Bloqueios | CRUD `/blocks`, `/recurring-blocks` (qualquer barbeiro ou a barbearia) |
| Dias fechados | CRUD `/closed-days` |
| Regras | `GET/PUT /settings` |
| Conteúdo | `GET/PUT /content` (fase 2) |
| Avaliações | `GET /reviews?status`, `POST /reviews/:id/approve`, `/hide`, `/reply` (fase 2) |
| Galeria | `POST /media` (multipart), `PATCH /media/:id`, `PUT /media/order`, `DELETE /media/:id` (fase 2) |
| Usuários | `GET /users?search` (para vincular barbeiro) |

### 9.6 Superadmin — `/api/super`
| Recurso | Rotas |
|---|---|
| Usuários | `GET /users`, `POST /users/:id/block`, `/unblock`, `PUT /users/:id/roles` |
| Sessões | `GET /sessions?userId`, `DELETE /sessions/:id`, `DELETE /users/:id/sessions` |
| Logs | `GET /access-logs?userId&country&event&from&to` (fase 3) |
| Auditoria | `GET /audit-logs` (fase 3) |
| Alertas | `GET /alerts`, `POST /alerts/:id/ack` (fase 3) |
| 2FA | `POST /2fa/setup`, `POST /2fa/verify` (fase 3) |

---

## 10. Autenticação e sessões

### 10.1 Fluxo Google OAuth
1. `GET /api/auth/google?returnTo=/agendar` → gera `state` + `code_verifier` (PKCE) e salva em um cookie `oauth_tmp` (httpOnly, 10 min). Valida o `returnTo` (só caminhos relativos internos).
2. Redireciona para o Google com os escopos `openid email profile`.
3. Callback: confere o `state`, troca o código, **valida o ID token** (`aud` = CLIENT_ID, `iss` = accounts.google.com, `exp`, `email_verified = true`).
4. Upsert do usuário por `google_sub`. Bloqueado → recusa. Primeiro login → papel `client`. E-mail em `SUPERADMIN_EMAILS` → garante o papel `superadmin`.
5. Cria a sessão (10.2) e redireciona para `returnTo`.

### 10.2 Tokens (ADR-004)
- Token = `crypto.randomBytes(32).toString('base64url')`. No banco fica só `sha256(token)`.
- **Cookies:**
  - `sr_at` (access): httpOnly, Secure, SameSite=Lax, Path=/, ~15 min
  - `sr_rt` (refresh): httpOnly, Secure, SameSite=Lax, **Path=/api/auth**, ~30 dias
- Cada requisição autenticada: hash do `sr_at` → busca a sessão (não revogada, não expirada, usuário não bloqueado) → atualiza `last_seen_at` (no máximo 1x por minuto).
- **Refresh:** valida o `sr_rt`, gera novos tokens, move o hash antigo para `refresh_token_history`.
  - **Reuso** (o hash recebido está no histórico) → revoga **toda a family e todas as sessões do usuário**, registra `refresh_reuse` e responde 401.
- O front, ao receber um 401 com `code: TOKEN_EXPIRED`, chama `/auth/refresh` uma vez e repete a requisição.

### 10.3 Limite de dispositivos (fase 3)
`settings.security.max_sessions` = `{ client: 3, barber: 3, owner: 3, superadmin: 2 }`. Ao criar uma sessão que passa do limite → revogar a sessão mais antiga (`revoked_reason = device_limit`).

### 10.4 2FA do superadmin (fase 3)
Depois do Google, se o usuário é superadmin com TOTP ativo → a sessão nasce com `mfa_pending = true` e só libera `/api/super/*` após `POST /auth/2fa`. O segredo é guardado criptografado (AES-256-GCM, chave `TOTP_ENC_KEY`). Os códigos de recuperação ficam com hash.

---

## 11. Segurança

### 11.1 MVP (obrigatório antes de ir ao ar)
- [ ] Tokens opacos com hash, rotação e detecção de reuso (seção 10)
- [ ] OAuth com state + PKCE + validação do ID token
- [ ] Middleware de RBAC em toda rota protegida (`requireRole('owner')` etc.) + checagem de **posse** (o barbeiro só mexe no que é dele)
- [ ] `@fastify/helmet`, CORS restrito a `APP_URL`, `trustProxy` configurado só para o nginx
- [ ] **CSRF:** SameSite=Lax + checagem do header `Origin` em métodos não-GET
- [ ] **Rate limit:** login 10/min por IP; criação de agendamento 10/h por usuário; avaliação 5/dia; upload 30/h; global 300/min por IP
- [ ] Zod em todo input (body, query, params); limites de tamanho
- [ ] Erros sem stack trace em produção; logs sem tokens e sem cookies (redact no pino)
- [ ] Postgres sem porta exposta; secrets só no `.env` (fora do Git)
- [ ] Política de privacidade + exclusão de conta (LGPD)

### 11.2 Fase 3
- [ ] Limite de dispositivos + tela "Meus dispositivos"
- [ ] 2FA TOTP do superadmin
- [ ] `access_logs` com geolocalização (GeoLite2) e painel com filtros
- [ ] Alertas: login de país novo, ≥ 5 falhas em 10 min por IP/usuário, reuso de refresh, superadmin vindo de IP novo
- [ ] `audit_logs` em toda ação do painel
- [ ] Bloqueio temporário de IP após muitas falhas
- [ ] **Retenção (LGPD):** apagar `access_logs` com mais de 90 dias (job diário); mencionar na política de privacidade

### 11.3 IP real atrás do nginx
nginx: `proxy_set_header X-Real-IP $remote_addr; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`
Fastify: `trustProxy` apontando para o IP/rede do proxy (não `true` genérico). Sem isso, todo IP aparece como o gateway do Docker.

### 11.4 GeoLite2 (ADR-005)
- Conta gratuita na MaxMind → `MAXMIND_ACCOUNT_ID` + `MAXMIND_LICENSE_KEY`.
- Container `maxmindinc/geoipupdate` atualiza o `GeoLite2-City.mmdb` num volume compartilhado com a API.
- A API abre o `.mmdb` com `@maxmind/geoip2-node` (Reader) na inicialização e recarrega quando o arquivo muda.
- O `.mmdb` **não vai para o Git**. A precisão é aproximada (cidade).

---

## 12. Frontend

### 12.1 Rotas
| Rota | Página | Acesso |
|---|---|---|
| `/` | Home: Hero, Sobre, Serviços, Barbeiros, Galeria, Avaliações, Contato | público |
| `/agenda` | Agenda pública (livre/ocupado por barbeiro) | público |
| `/agendar` | Fluxo de agendamento (stepper) | público até confirmar; login na confirmação |
| `/privacidade` | Política de privacidade | público |
| `/minha-conta` | Perfil + meus agendamentos | cliente |
| `/minha-conta/dispositivos` | Meus dispositivos | cliente (fase 3) |
| `/barbeiro` | Minha agenda (dia/semana) + bloqueios | barbeiro |
| `/painel` | Dashboard do dono | dono |
| `/painel/agenda` | Agenda geral | dono |
| `/painel/servicos` | CRUD de serviços | dono |
| `/painel/barbeiros` | CRUD de barbeiros, expediente, vínculo | dono |
| `/painel/bloqueios` | Bloqueios e dias fechados | dono |
| `/painel/regras` | Regras de agendamento | dono |
| `/painel/avaliacoes` | Moderação | dono (fase 2) |
| `/painel/galeria` | Galeria | dono (fase 2) |
| `/painel/conteudo` | Textos e seções | dono (fase 2) |
| `/super/*` | Usuários, sessões, logs, alertas, auditoria | superadmin |

### 12.2 Fluxo `/agendar`
Stepper: **Serviço → Barbeiro → Dia → Horário → Confirmar**.
- O estado fica na URL (`?service=&barber=&date=&time=`), para sobreviver ao redirecionamento do login.
- "Confirmar" sem sessão → `/api/auth/google?returnTo=<url atual>`.
- Sucesso → tela com resumo, botão **"Adicionar ao Google Agenda"** (link `https://calendar.google.com/calendar/render?action=TEMPLATE&text=...&dates=...&details=...&location=...`) e **"Baixar .ics"**. O link e o arquivo usam o mesmo texto: `appointmentCalendarEvent` + `googleCalendarUrl` em `packages/shared`.
- `409 SLOT_TAKEN` → mensagem amigável + recarregar os horários.

### 12.3 Componentes vindos do site atual
`Header` (sticky + menu mobile), `Hero`, `About`, `Gallery` (lightbox), `Reviews`, `Team`, `Contact`, `Footer`. O antigo `index.js` (loader, sticky, toggle, scroll suave) vira hooks.

### 12.4 Requisitos gerais
- Mobile-first (a maioria dos clientes vai acessar pelo celular)
- Acessibilidade: contraste AA, foco visível, navegação por teclado, `alt` nas imagens
- Performance: Lighthouse ≥ 90 no mobile; imagens WebP responsivas com `loading="lazy"`; code splitting por rota (painéis e 3D em chunks separados)
- SEO: título e descrição por página, Open Graph, JSON-LD `HairSalon`/`LocalBusiness` com endereço e horário
- Estados de loading, vazio e erro em todas as telas de dados

---

## 13. Identidade visual

### Tokens (`apps/web/src/styles/tokens.css`)
```css
:root {
  --color-primary: #e2bb3d;
  --color-gradient-from: #ffdb65;
  --color-gradient-to: #f7aa1c;
  --color-bg: #10100f;
  --color-bg-alt: #141313;
  --color-surface: #1c1b1a;      /* cards/painéis — novo */
  --color-text: #f6f6f6;
  --color-text-muted: #a8a49c;   /* novo */
  --color-white: #ffffff;
  /* estados — contraste conferido no item 1.15 (WCAG AA) */
  --color-success: #4caf7a;
  --color-danger:  #e05a4f;      /* fundo/borda; texto escuro por cima (5,2:1) */
  --color-danger-text: #ee857d; /* texto de erro: o danger dá só 4,7:1 na superfície */
  --color-warning: #e2a33d;
  --color-slot-free: #2e7d52;
  --color-slot-busy: #5a5650;
  --color-slot-blocked: #3a3835;
  --radius: 8px;
  --shadow: 0 0 15px rgba(0,0,0,.25);
  --ease-snappy: cubic-bezier(0.23, 1, 0.32, 1); /* entradas e feedback */
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
}
```

### Tipografia
- Títulos: **Cinzel** 700/800, com gradiente dourado (`background-clip: text`)
- Corpo: **Poppins** 300–700
- Decorativa opcional: Lemon
- Self-hosted em woff2 (`@fontsource/*`), `font-display: swap`. **Não** importar as outras ~10 fontes do CSS antigo.

### Estilo
Escuro, elegante, com o dourado como destaque e um ar clássico de barbearia. Animações de entrada suaves (fade-up), respeitando `prefers-reduced-motion`.

**Contraste (item 1.15):** todas as cores de texto passam AA (≥ 4,5:1) sobre `bg`, `bg-alt` e `surface`. Branco sobre `danger` reprova (3,7:1): use texto escuro. `slot-blocked` contra o fundo dá só 1,6:1 (indicador precisa de 3:1): resolver na agenda pública (item 1.19) com borda/textura ou outra cor.

---

## 14. Tela de abertura (tesoura 3D)

**Fase 2.** Componente isolado em `apps/web/src/features/intro/`.

### Roteiro (≤ 2,5 s)
1. **Espera:** fundo `--color-bg`, logo + "SeoRafa" em Cinzel dourado. A tesoura 3D flutua, gira devagar e abre/fecha de leve; no desktop inclina com o mouse. Texto "Clique para entrar".
2. **Corte:** ao clicar (ou Enter/Espaço), a tesoura atravessa a tela abrindo e fechando; uma linha dourada (SVG `stroke-dashoffset`) segue atrás. Som opcional.
3. **Revelação:** duas camadas com `clip-path` (metade de cima e de baixo) se afastam; o Hero aparece em fade-up.

### Implementação
- R3F + drei (`useGLTF`); cada lâmina é um objeto separado com o pivô no parafuso; abrir/fechar = rotação em Z.
- Trajetória com Motion/GSAP; divisão da tela com Motion animando o `clip-path`/`translateY`.
- Modelo `.glb` comprimido (Draco/Meshopt) **< 500 KB**, em `apps/web/public/models/scissors.glb`.
- Referência visual: `docs/_anexos/tesoura-referencia.png` (aço escovado + parafuso dourado).

### Regras
- [ ] Só na **primeira visita** (`sessionStorage`/cookie `sr_intro_seen`)
- [ ] Botão **"Pular"** sempre visível
- [ ] `prefers-reduced-motion` → não mostra
- [ ] Só na rota `/` acessada diretamente; links diretos (`/agendar` etc.) não passam pela abertura
- [ ] É um **overlay** sobre o site já renderizado (SEO e carregamento em paralelo)
- [ ] `React.lazy` para o three + modelo; sem WebGL → fallback 2D ou pula
- [ ] Foco no botão de entrar; acessível por teclado

---

## 15. Galeria e Supabase Storage

### Buckets (públicos para leitura)
| Bucket | Conteúdo |
|---|---|
| `galeria` | Fotos dos cortes |
| `equipe` | Fotos dos barbeiros |
| `site` | Logo, imagem de fundo do hero, fachada |

> Público = qualquer um com a URL acessa. "Oculto" no painel só remove a foto do site. Conteúdo sensível → bucket privado + signed URL.

### Pipeline de upload (API)
1. `@fastify/multipart`, máx. 10 MB por arquivo, até 20 por envio.
2. Validar o tipo pelos **magic bytes** (jpeg, png, webp, heic).
3. `sharp`: `.rotate()` (orientação EXIF) → remover os metadados → gerar WebP em 400/800/1600 px (qualidade ~80).
4. Upload para `<bucket>/<uuid>/<largura>.webp` com a service key.
5. Salvar em `media` (`variants`, width, height).
6. Excluir = apagar todas as variantes do bucket + a linha no banco.

### Migração do site atual
Script `apps/api/scripts/migrate-legacy-images.ts`: lê as imagens do repo antigo, otimiza, sobe para os buckets e cria os registros. Ignorar `Fundo2.jpg`, `IMG_13.PNG`, `testi3.jpg` (não usadas; confirmar com o dono).

---

## 16. Infraestrutura e deploy

### 16.1 docker-compose.yml (produção — esboço)
```yaml
services:
  web:
    build: { context: ., dockerfile: docker/web.Dockerfile }
    restart: unless-stopped
    ports: ["127.0.0.1:8080:80"]       # só localhost; o nginx do host faz o proxy

  api:
    build: { context: ., dockerfile: docker/api.Dockerfile }
    restart: unless-stopped
    env_file: .env
    depends_on: [postgres]
    ports: ["127.0.0.1:3333:3333"]
    volumes: ["geoip:/usr/share/GeoIP:ro"]   # fase 3

  postgres:
    image: postgres:17-alpine
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${POSTGRES_DB}
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes: ["pgdata:/var/lib/postgresql/data"]
    # SEM ports: só a rede interna

  geoipupdate:                          # fase 3
    image: maxmindinc/geoipupdate
    restart: unless-stopped
    environment:
      GEOIPUPDATE_ACCOUNT_ID: ${MAXMIND_ACCOUNT_ID}
      GEOIPUPDATE_LICENSE_KEY: ${MAXMIND_LICENSE_KEY}
      GEOIPUPDATE_EDITION_IDS: GeoLite2-City
      GEOIPUPDATE_FREQUENCY: 72
    volumes: ["geoip:/usr/share/GeoIP"]

volumes: { pgdata: {}, geoip: {} }
```
A API roda `prisma migrate deploy` ao iniciar (entrypoint).

### 16.2 nginx do host (`docker/nginx/seorafa.conf` — esboço)
```nginx
server {
  listen 443 ssl http2;
  server_name seorafa.com.br;                  # definir o domínio
  # ssl_certificate ... (certbot)

  client_max_body_size 25m;
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

  location /api/ {
    proxy_pass http://127.0.0.1:3333;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
  }
}
server { listen 80; server_name seorafa.com.br; return 301 https://$host$request_uri; }
```
O container `web` (nginx:alpine) serve o build com fallback de SPA (`try_files $uri /index.html`) e cache longo nos assets com hash.

### 16.3 Backups
- Cron diário: `docker compose exec -T postgres pg_dump -Fc ... > backup-AAAA-MM-DD.dump`
- Retenção: 7 diários + 4 semanais; cópia **fora da VPS** (bucket privado `backups` no Supabase ou outro storage)
- Testar a restauração antes do lançamento

### 16.4 Hardening da VPS
Firewall liberando só 22/80/443 · SSH só com chave, sem root · fail2ban · unattended-upgrades · `.env` com `chmod 600`.

### 16.5 Deploy
Início: manual (`git pull && docker compose up -d --build`). Depois: GitHub Actions → SSH → o mesmo comando, disparado por tag ou push na `main`.

---

## 17. Variáveis de ambiente

`.env.example`:
```bash
# Geral
NODE_ENV=development
APP_URL=http://localhost:5173          # front (CORS, redirects)
API_URL=http://localhost:3333
TZ_BUSINESS=America/Sao_Paulo

# Banco
POSTGRES_DB=seorafa
POSTGRES_USER=seorafa
POSTGRES_PASSWORD=troque-isto
DATABASE_URL=postgresql://seorafa:troque-isto@localhost:5432/seorafa

# Google OAuth
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:3333/api/auth/google/callback

# Sessões
COOKIE_SECURE=false                    # true em produção
ACCESS_TTL_MIN=15
REFRESH_TTL_DAYS=30
SUPERADMIN_EMAILS=matheus.castilho@castilhosolutions.cloud

# Supabase (só a API)
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=

# Proxy
TRUST_PROXY=127.0.0.1                  # IP/rede do nginx

# Fase 3
GEOIP_DB_PATH=/usr/share/GeoIP/GeoLite2-City.mmdb
MAXMIND_ACCOUNT_ID=
MAXMIND_LICENSE_KEY=
TOTP_ENC_KEY=                          # 32 bytes em base64
```
As envs são validadas com Zod em `apps/api/src/config/env.ts`: falta de variável = a API não sobe.

---

## 18. Ambiente de desenvolvimento

Pré-requisitos: Node LTS, pnpm (`corepack enable`), Docker, Git, VS Code.

```bash
git clone <repo> seorafa && cd seorafa
pnpm install
cp .env.example .env                 # preencher o Google OAuth (credencial de dev) e o Supabase
docker compose -f docker-compose.dev.yml up -d postgres
pnpm --filter api prisma migrate dev
pnpm --filter api prisma db seed
pnpm dev                             # sobe web (5173) e api (3333) em paralelo
```

- O Vite faz proxy de `/api` → `http://localhost:3333` (cookies no mesmo origin em dev).
- Google Cloud: crie uma credencial **separada** para dev, com o redirect `http://localhost:3333/api/auth/google/callback`.
- Supabase: crie um projeto de **dev** ou buckets com o prefixo `dev-`.

### Scripts (raiz)
| Script | Faz |
|---|---|
| `pnpm dev` | web + api em modo watch |
| `pnpm build` | build de todos os pacotes |
| `pnpm lint` / `pnpm format` | ESLint / Prettier |
| `pnpm typecheck` | `tsc --noEmit` em todos |
| `pnpm test` | Vitest |
| `pnpm test:e2e` | Playwright |

### Extensões úteis do VS Code
ESLint, Prettier, Tailwind CSS IntelliSense, Prisma, Docker, Error Lens, Obsidian MD (opcional).

---

## 19. Convenções de código e Git

- **Idioma:** código, tabelas, rotas da API e commits em **inglês**; textos da UI e rotas do front em **português**; documentação em português.
- Arquivos `kebab-case.ts`; componentes `PascalCase.tsx`; hooks `useAlgo.ts`.
- Nada de `any`; erros de domínio como classes (`AppError(code, status)`).
- Valores de dinheiro sempre em centavos; formatar só na UI (`Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`).
- Datas: o backend trabalha em UTC; conversão de fuso só no cálculo de disponibilidade e na UI.
- **Branches:** `main` (produção) · `develop` · `feat/<assunto>` · `fix/<assunto>`.
- **Commits:** Conventional Commits (`feat(booking): add availability endpoint`).
- **Fluxo solo:** cada item do checklist vira um commit direto na `develop` (sem PR), enviado com lint, typecheck, testes e build verdes; o CI roda a cada push. A `main` é produção e recebe a `develop` a cada entrega.
- Toda decisão de arquitetura nova → ADR em `docs/03 - Decisões/`.

---

## 20. Testes

| Tipo | O quê | Ferramenta |
|---|---|---|
| Unit | `availability()` (feriado, bloqueio, almoço, borda de expediente, duração que não cabe, antecedência, janela), regra das 24h, rotação/reuso de token | Vitest |
| Integração | Rotas da API contra o Postgres de teste (container); **concorrência**: 2 agendamentos simultâneos no mesmo slot → um 201 e um 409; RBAC (barbeiro não vê agenda alheia) | Vitest + Fastify `inject` |
| E2E | Agendar do início ao fim (login mockado), cancelar, moderar avaliação | Playwright |

Meta: cobertura alta no módulo `booking` e em `auth`; o resto conforme o bom senso.

---

## 21. Plano de implementação (checklist)

> Siga em ordem. Cada item ≈ 1 PR pequeno.

### Fase 0 — Fundação
- [x] 0.1 Criar o repositório (projeto solo: sem aprovação obrigatória nos PRs)
- [x] 0.2 Monorepo pnpm (`apps/web`, `apps/api`, `packages/shared`) + TS strict + paths
- [x] 0.3 ESLint + Prettier + husky + lint-staged
- [x] 0.4 `docker-compose.dev.yml` (postgres) + `.env.example` + validação de envs
- [x] 0.5 API "hello": Fastify + helmet + cors + pino + `/api/health`
- [x] 0.6 Web "hello": Vite + React + Tailwind + tokens + router + proxy `/api`
- [x] 0.7 CI (lint, typecheck, test)
- [~] 0.8 Mover o vault Obsidian para `docs/` e este arquivo para a raiz (+ `CLAUDE.md`)
- [ ] 0.9 Google Cloud: projeto, tela de consentimento, credenciais dev/prod
- [ ] 0.10 Supabase: projeto + buckets `galeria`, `equipe`, `site`
- [ ] 0.11 Domínio + DNS + nginx + certbot na VPS

### Fase 1 — MVP
**Banco e auth**
- [x] 1.1 Prisma schema da fase 1 + migration (incluindo `btree_gist` + exclusion constraint)
- [x] 1.2 Seed com os dados do site atual
- [x] 1.3 Lib crypto (token, sha256) + módulo de sessões
- [x] 1.4 Google OAuth (state, PKCE, validação do ID token, `returnTo`)
- [x] 1.5 Refresh com rotação + detecção de reuso + logout + `/me`
- [x] 1.6 Plugins `authenticate`, `requireRole`, checagem de Origin, rate limits

**Agenda**
- [x] 1.7 CRUD admin: serviços, barbeiros (+ serviços, expediente, vínculo de usuário)
- [x] 1.8 CRUD: bloqueios (avulsos/recorrentes), dias fechados, settings
- [x] 1.9 `availability()` pura + testes unitários
- [x] 1.10 Endpoints públicos: content, barbers, services, availability, schedule
- [x] 1.11 Criar/cancelar agendamento + limite por cliente + snapshot + 409 + testes de concorrência
- [x] 1.12 Rotas do barbeiro (agenda própria, status, bloqueios) com checagem de posse
- [x] 1.13 Rotas admin de agenda (lista, status, cancelar)
- [x] 1.14 Gerador de `.ics` + link do Google Agenda

**Front**
- [x] 1.15 Componentes base (Button, Card, Input, Select, Modal, Toast, Badge, Skeleton)
- [x] 1.16 Layout público + Header/Footer + seções da home (conteúdo do seed; galeria estática temporária)
- [ ] 1.17 Auth no front (`useMe`, interceptor de refresh, guardas de rota)
- [ ] 1.18 `/agendar` (stepper + login no meio do fluxo + tela de sucesso)
- [ ] 1.19 `/agenda` pública
- [ ] 1.20 `/minha-conta` (agendamentos, cancelar, editar perfil, excluir conta)
- [ ] 1.21 `/barbeiro`
- [ ] 1.22 `/painel` (agenda, serviços, barbeiros, bloqueios, dias fechados, regras)
- [ ] 1.23 `/super` básico (usuários, papéis, bloquear, sessões)
- [ ] 1.24 `/privacidade`

**Produção**
- [ ] 1.25 Dockerfiles + `docker-compose.yml` + entrypoint com migrate
- [ ] 1.26 Backup diário + teste de restauração
- [ ] 1.27 Hardening da VPS
- [ ] 1.28 SEO (metas, OG, JSON-LD) + Lighthouse ≥ 90
- [ ] 1.29 Teste com o dono e os barbeiros → ajustes → **lançamento**

### Fase 2 — Conteúdo e visual
- [ ] 2.1 Pipeline de upload (sharp → Supabase) + tabela `media`
- [ ] 2.2 Script de migração das imagens legadas
- [ ] 2.3 `/painel/galeria` (upload múltiplo, reordenar, legenda, visível) + galeria pública com lightbox
- [ ] 2.4 Fotos de barbeiros via `media`
- [ ] 2.5 Avaliações: API + seção pública (média) + `/painel/avaliacoes`
- [ ] 2.6 `/painel/conteudo` (textos, contatos, seções on/off e a ordem)
- [ ] 2.7 Modelo 3D da tesoura (Blender) + `.glb` comprimido
- [ ] 2.8 Tela de abertura (seção 14) + fallback + regras

### Fase 3 — Segurança avançada e extras
- [ ] 3.1 `access_logs` + GeoLite2 (geoipupdate + Reader) + painel com filtros
- [ ] 3.2 Limite de dispositivos + "Meus dispositivos"
- [ ] 3.3 2FA TOTP do superadmin + códigos de recuperação
- [ ] 3.4 Alertas de segurança (+ canal: e-mail/Telegram — a definir)
- [ ] 3.5 `audit_logs` em todas as ações do painel
- [ ] 3.6 Bloqueio temporário de IP
- [ ] 3.7 Job de retenção (logs > 90 dias)
- [ ] 3.8 Sincronização com o Google Agenda do dono (OAuth separado, escopo `calendar.events`, só para a conta dele)
- [ ] 3.9 Lembretes (WhatsApp/e-mail — a definir)
- [ ] 3.10 Relatórios (pico, serviços, faltas)

---

## 22. Decisões registradas (ADRs)

| ADR | Decisão |
|---|---|
| 001 | **Postgres na VPS guarda todos os dados; Supabase só para o Storage** (buckets). Só o backend acessa o Supabase. Sem Supabase Auth. |
| 002 | **Agenda pública mostra só livre/ocupado.** O endpoint público nunca retorna dados do cliente. |
| 003 | **Google Agenda no MVP = link de template + `.ics`.** Sem o escopo `calendar.events` para clientes (evita a verificação do Google). A agenda do dono sincroniza na fase 3. |
| 004 | **Tokens opacos aleatórios, com hash SHA-256 no banco, refresh com rotação e detecção de reuso**, em cookies httpOnly. |
| 005 | **Geolocalização por IP com MaxMind GeoLite2** (`.mmdb` local, atualizado pelo geoipupdate). |
| 006 | **Tela de abertura** com tesoura 3D (R3F), só na 1ª visita, overlay sobre o site, com Pular e reduced-motion. Fase 2. |
| 007 | **Stack padrão:** pnpm + Vite/React + Tailwind + Fastify + Prisma + Zod + Vitest. *(em uso desde a fase 0)* |
| 009 | **Navalha 3D na home** (R3F, pacote sob demanda, sem GSAP/Lenis); não carrega com reduced-motion, economia de dados ou sem WebGL. *(proposta)* |

---

## 23. Pendências

### Com o dono
- [ ] Lista de serviços (preço e duração), se for entrar antes do painel
- [ ] Antecedência mínima (padrão 1h), janela (30 dias), limite por cliente (2)
- [ ] Confirmação automática ou manual?
- [ ] Horários na **grade** a partir do início do expediente (padrão adotado no item 1.9: após um corte de 40 min às 9h, o próximo horário é 9h45) ou **logo após** o atendimento anterior (9h40)?
- [ ] Regra para falta?
- [ ] Só quem foi atendido pode avaliar?
- [ ] O dono também atende como barbeiro?
- [x] O barbeiro edita a própria foto? **Sim** (confirmado em 2026-12-24; `PATCH /api/barber/profile` no item 1.12, upload no 2.4). O Instagram: a confirmar
- [ ] O dono vê os logs de acesso? (padrão: não)
- [ ] Domínio do site
- [ ] Fotos novas da equipe e da fachada; o texto da história continua o mesmo?
- [ ] Confirmar o descarte das imagens não usadas

### Técnicas
- [x] Confirmar a stack padrão (ADR-007)
- [ ] Canal dos alertas de segurança e dos lembretes
- [ ] Deploy manual ou automático

---

## 24. Instruções para o Claude

> Seção para o assistente de código (Claude Code / Claude no VS Code).

1. **Leia este arquivo inteiro antes de qualquer tarefa.** Para o detalhamento, consulte `docs/`.
2. Trabalhe **um item do checklist (seção 21) por vez**, em mudanças pequenas e revisáveis.
3. **Regras de negócio só no backend.** Nunca confie em dados do front para disponibilidade, preço ou permissão.
4. Toda rota nova: schema Zod (em `packages/shared` quando o front também usa) + `authenticate`/`requireRole` + checagem de posse + teste.
5. **Nunca** exponha dados de cliente em `/api/public/*`.
6. **Nunca** coloque secrets no código, em logs ou no Git. Use `config/env.ts`.
7. Datas: UTC no banco; use `TZ_BUSINESS` só no cálculo de disponibilidade e na formatação.
8. Dinheiro em centavos (int).
9. Mudanças de schema → migration Prisma; constraints especiais → SQL manual na migration.
10. Antes de terminar: `pnpm lint && pnpm typecheck && pnpm test`.
11. Uma decisão nova de arquitetura → proponha um ADR em `docs/03 - Decisões/` usando `docs/_templates/Template ADR.md`.
12. Textos de UI em **português do Brasil**; código e commits em inglês (Conventional Commits).
13. Na dúvida sobre uma regra de negócio, **pergunte** em vez de inventar e registre em "Pendências".
