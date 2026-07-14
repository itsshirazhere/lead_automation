# CLAUDE.md

Guidance for Claude Code (and any future maintainer) working in this repository.

## What this project is

A personal, local-first Lead Intelligence Engine. Full product scope and workflow:
`docs/PRODUCT.md`. Full architecture and every locked architectural decision:
`docs/ARCHITECTURE.md`. Full database schema: `docs/DATABASE.md`.

Read those three before making any non-trivial change — they are the design record
this project was built against, not background reading you can skip.

## Living-document rule (mandatory)

These three docs must stay in sync with the code. Whenever a change you make falls
into one of these categories, update the corresponding doc **in the same change**,
not as a follow-up:

| If your change... | Update... |
|---|---|
| Adds/changes a product workflow step, the automation philosophy, MVP scope, or a non-goal | `docs/PRODUCT.md` |
| Adds/changes a module, a port/interface, a decision listed in the D1–D16 decision log, the folder structure, or introduces a new architectural decision not yet recorded | `docs/ARCHITECTURE.md` (append a new `D<n>` entry — do not silently overwrite prior decisions; if a past decision is being reversed, say so explicitly and why) |
| Adds/changes a Prisma model, field, enum, index, or migration | `docs/DATABASE.md` (both the field table and the canonical `schema.prisma` block must match the real `prisma/schema.prisma`) |

If a task seems to require breaking one of the architectural boundaries described
in `docs/ARCHITECTURE.md` (e.g. `core` importing from an adapter, business logic
leaking into the LinkedIn adapter, workflow logic leaking into the AI adapter),
stop and flag it rather than working around it — that boundary was a deliberate
decision, not an oversight.

## Core boundaries (enforced by ESLint import rules)

- `src/core/**` must never import from `src/adapters/**`, `src/server/**`, or
  `src/web/**`.
- Browser automation (`src/adapters/linkedin`) contains no business/decision logic
  — it only executes what the core tells it to.
- The AI adapter (`src/adapters/ai-manual`, later an API adapter) contains no
  workflow logic — it only evaluates what it's given and returns structured output.
- Every risky action (`CONNECT`, `MESSAGE`, `FOLLOW`, `LIKE`, `COMMENT`) must pass
  through the policy gate in `src/core/policy` before `executeAction` is called.
  Never call `executeAction` directly from the server or UI layer.

## Stack

TypeScript, Node.js, SQLite (via Prisma), Playwright, Fastify, tRPC, React + Vite.
No new technology gets introduced without discussing it first — see
`docs/ARCHITECTURE.md` D1–D16 for what was already decided and why.

## Local dev

```
npm install
npx prisma migrate dev
npm run dev        # runs server + web together
```

`data/dev.db`, `data/screenshots/`, and `logs/app.log` are local-only and
gitignored — never commit them.
