# Architecture — Lead Intelligence Engine

> This is a living document. Any architectural decision made after this point —
> new module, changed boundary, new adapter, changed data flow — must be recorded
> here as part of the same change, not after the fact. See `CLAUDE.md` for the
> update rule. See `docs/PRODUCT.md` for the product this serves and
> `docs/DATABASE.md` for schema detail.

## 1. Shape of the system

Hexagonal / ports-and-adapters. The core domain defines interfaces ("ports"); every
platform, storage engine, and AI evaluation source is an adapter implementing one of
those ports. The core never imports an adapter directly.

```
                        ┌─────────────────────────┐
                        │   Core Domain / Engine   │
                        │  (Lead lifecycle, state  │
                        │   machine, policies)     │
                        └───────────┬─────────────┘
                                    │ depends on (interfaces only)
        ┌───────────────┬──────────┼──────────┬───────────────┐
        │                │                     │               │
   PlatformPort      StoragePort         AIEvalPort      ApprovalPort
        │                │                     │               │
  ┌─────┴─────┐   ┌──────┴──────┐   ┌──────────┴─────────┐  ┌──┴──────┐
  │ LinkedIn  │   │   SQLite    │   │   ManualAIAdapter    │  │ server/ │
  │  Adapter  │   │  (Prisma)   │   │  (JSON export/import)│  │  + web/ │
  │(Playwright)│  └─────────────┘   │ (later: ApiAIAdapter)│  └─────────┘
  └───────────┘                     └──────────────────────┘
```

Rule enforced by lint (Decision 1): `src/core/**` may not import from
`src/adapters/**`, `src/server/**`, or `src/web/**`.

## 2. Module map

| Module | Path | Responsibility | Must NOT contain |
|---|---|---|---|
| Core Engine | `src/core/engine` | Lead lifecycle state machine, orchestration | Platform or AI-specific logic |
| Ports | `src/core/ports` | `PlatformPort`, `StoragePort`, `AIEvalPort` interfaces | Implementations |
| Policy Engine | `src/core/policy` | AUTO/MANUAL decision per action type | Platform mechanics |
| Error taxonomy | `src/core/errors` | Shared typed error categories | — |
| LinkedIn Adapter | `src/adapters/linkedin` | Playwright mechanics for LinkedIn | Business/decision logic |
| Storage Adapter | `src/adapters/storage` | Prisma-backed repositories | Workflow logic |
| Manual AI Adapter | `src/adapters/ai-manual` | JSON export/import files | Prompt content itself (lives in `prompts/`) |
| Platform Registry (composition root) | `src/server/platform-registry.ts` | Static map of platform key → adapter; the one place allowed to import both core ports and concrete adapters | Business logic — it only wires, never decides |
| Server | `src/server` | Fastify host + tRPC router, job lock | Business rules (delegates to core) |
| Web | `src/web` | React/Vite UI: leads, approvals, settings | Business rules |
| Config | `config/` | `policy.json`, `rate-limits.json` | — |
| Prompts | `prompts/` | Versioned system prompts for evaluation | — |

## 3. Decision log

### D1 — Project structure
Single npm package. Folder-based module boundaries (`src/core`, `src/adapters/*`,
`src/server`, `src/web`), enforced by import-boundary ESLint rules rather than
workspace packages. Revisit if/when a third platform adapter makes hard package
boundaries worth the tooling cost.

### D2 — Workflow state machine
Explicit finite state machine with a central transition table; illegal transitions
are rejected by the engine, not just by convention.

```
DISCOVERED
   ↓ (collect post+author)
COLLECTED
   ↓ (export batch)
EXPORTED
   ↓ (import Claude output)
EVALUATED
   ↓ (map evaluation → suggested action, check policy)
ACTION_SUGGESTED
   ↓ (human approves/rejects, or policy = AUTO)      ↓
APPROVED                                          REJECTED (terminal)
   ↓ (executor runs)
EXECUTED → DONE
   ↓ (on failure)
FAILED (can retry → back to APPROVED)
```

### D3 — Data model
`Author` and `Post` are separate, deduplicated entities. `Lead` wraps exactly one
`Post` and carries the state machine. Same author posting twice relevant content →
one `Author` row, two `Post` rows, two `Lead` rows. Full field-level detail in
`docs/DATABASE.md`.

### D4 — AI evaluation contract
- Export and import are both **structured JSON** (not Markdown/CSV) — same shape a
  future API adapter would send/receive, so `ManualAIAdapter` and a later
  `ApiAIAdapter` share one contract.
- System prompts are **versioned files** (`prompts/lead-evaluation.v1.md`,
  `v2.md`, …), never edited in place. Every `Evaluation` record stores the prompt
  version that produced it, so historical scores stay interpretable even after the
  prompt changes.

### D5 — Platform abstraction
Coarse-grained `PlatformPort`:
```ts
interface PlatformPort {
  search(criteria: SearchCriteria): Promise<PostRef[]>;
  collectPost(ref: PostRef): Promise<Post>;
  collectAuthor(ref: PostRef): Promise<Author>;
  executeAction(action: Action): Promise<ActionResult>;
  supportedActions(): ActionType[];
  assertAuthenticated(): Promise<void>; // see D16
}
```
Four verbs plus session/capability introspection. Actions unsupported by a platform
are simply absent from `supportedActions()` — no method-per-capability explosion.

### D6 — Browser automation posture
Playwright, **headful**, persistent browser context (`launchPersistentContext`) so
your real LinkedIn login is reused across runs. Human-paced: randomized delays
(2-6s) between actions, hard cap on actions-per-session (`rate-limits.json`). This
is the conservative choice given real account-restriction risk — see
`docs/PRODUCT.md` §9.

### D7 — Approval & policy system
`config/policy.json` maps `ActionType → 'AUTO' | 'MANUAL'`. Every suggested action
passes through one central gate in the engine before `executeAction` is ever called:
`MANUAL` → inserted into the approval queue (persisted, visible in the UI);
`AUTO` → sent straight to the executor. No code path calls `executeAction` without
going through this gate.

### D8 — Storage
SQLite via **Prisma** (schema-driven, auto-generated migrations via
`prisma migrate dev`). Repository interfaces (`StoragePort`) sit in `core/ports`;
`src/adapters/storage` implements them using Prisma Client. Full schema in
`docs/DATABASE.md`.

### D9 — Interaction surface
**Local web app** is primary — not a CLI. A Fastify server hosts a **tRPC** router
(end-to-end typed, no separate REST schema — justified because this is a single
TypeScript codebase with exactly one consumer, its own frontend). The frontend is
**React + Vite**, consuming the backend via tRPC's React Query integration. Buttons
trigger discover/collect/export/execute; leads, evaluations, and the approval queue
render as real lists, not text output.

### D10 — Configuration
Hybrid: `config/policy.json` and `config/rate-limits.json` are hand-edited files
(deliberate, infrequent, review-worthy changes). Search keywords live in the DB
(`Keyword` table) and are edited from the web UI's discovery screen (frequent,
low-stakes changes).

### D11 — Logging & audit trail
Two separate systems, deliberately not merged:
- `AuditLog` **DB table** — append-only, business-meaningful history (state
  transitions, executed actions, job failures with category/message/screenshot).
  Queryable from the UI, rendered as a per-lead timeline.
- `logs/app.log` — rotating **pino** file for operational/debug noise (navigation
  steps, retries, stack traces). Not meant to be read from the UI.

### D12 — Error handling / retry strategy
**Fail-fast.** On any unrecoverable adapter error, abort the current job
immediately, log full detail (see D16), and leave the affected lead in its last
known-good state. No automatic retries — especially never around `executeAction`,
where a retry risks double-submitting a real-world action (e.g. two connection
requests). Re-invocation after a failure is always a deliberate, manual action from
the UI.

### D13 — Deduplication
Generic `sourceUrl` field on `Post` — the platform's own canonical permalink,
**normalized** (tracking query params and trailing slashes stripped) — not a
platform-specific field name, not a content hash. Enforced by a DB-level unique
constraint as a backstop against duplicate-insert bugs, not just an
application-level check. This generalizes across every future platform adapter:
each one just needs to supply its own canonical post URL.

### D14 — Adapter registration
Static registry, explicit imports, compile-time checked against `PlatformPort`. No
filesystem/dynamic plugin loading — there is no third-party plugin use case here,
only adapters this project's own author writes.

**Correction during implementation:** the decision preview originally showed this
registry living at `src/core/platform-registry.ts`. That's wrong — it directly
imports a concrete adapter (`LinkedInAdapter`), which violates D1's rule that
`src/core` must never import from `src/adapters`. The registry is a *composition
root* (the one place ports and adapters get wired together), which by definition
sits at the edge of the system, not inside the core. It now lives at
`src/server/platform-registry.ts`. `docs/ARCHITECTURE.md` §2 and §4 reflect the
corrected location.

### D15 — Job execution model
Long-running Playwright jobs (discover/collect/execute) run **in-process on the
server**, gated by a single in-memory lock — enforcing at most one job at a time,
which matches D6's single persistent browser session (there is structurally only
one browser window; concurrency can never exceed 1). The web UI starts a job via a
tRPC mutation that returns immediately, then polls a `getJobStatus` query for live
progress and disables other run-triggering buttons while a job is active. No
external queue (BullMQ/Redis) — that infrastructure solves for multi-worker
concurrency this app cannot use.

### D16 — Session/failure detection and classification
- **Detection is proactive, then reactive.** Every job (`discover`, `collect`,
  `execute`) starts with `assertAuthenticated()` — a fast check (e.g. presence of
  the logged-in nav) before any real work begins. As a backstop, every subsequent
  page operation during the job also checks for login/checkpoint indicators, in
  case the session dies mid-job.
- **Errors are classified**, not just surfaced raw. A fixed error taxonomy, thrown
  by adapters and understood by the core:
  - `SESSION_EXPIRED` — logged out; requires manual re-login in the automation
    window.
  - `CHECKPOINT_CHALLENGE` — LinkedIn CAPTCHA/identity verification; requires
    manual action in the automation window.
  - `RATE_LIMIT_CAP_REACHED` — the session's own configured action cap was hit.
  - `PAGE_STRUCTURE_CHANGED` — expected element/selector not found; likely a
    LinkedIn UI change, needs adapter maintenance.
  - `NETWORK_TIMEOUT` — transient network/page-load failure.
  - `UNKNOWN` — fallback bucket; carries the raw error message verbatim.
  
  Every failure is recorded with `{ category, message, screenshotPath, occurredAt,
  leadId? }` in `AuditLog` and surfaced in the UI with a category-specific,
  actionable message (not a raw stack trace) — e.g. "Session expired — log in to
  LinkedIn in the automation window, then retry this job."
- Because the browser context is persistent (D6) and jobs fail fast (D12), recovery
  from `SESSION_EXPIRED`/`CHECKPOINT_CHALLENGE` is always: leave the visible browser
  window open, resolve it by hand, re-trigger the job from the UI.

## 4. Folder structure

```
lead_automation/
  docs/
    PRODUCT.md
    ARCHITECTURE.md
    DATABASE.md
  prompts/
    lead-evaluation.v1.md
  config/
    policy.json
    rate-limits.json
  prisma/
    schema.prisma
    migrations/
  src/
    core/
      entities/         Author, Post, Lead, Evaluation, SuggestedAction types
      ports/             PlatformPort, StoragePort, AIEvalPort interfaces
      engine/            state machine, transition table, orchestration
      policy/            policy.json loader + AUTO/MANUAL gate
      errors/            typed error taxonomy
    adapters/
      linkedin/          Playwright adapter implementing PlatformPort
      storage/           Prisma repositories implementing StoragePort
      ai-manual/         JSON export/import implementing AIEvalPort
    server/
      trpc/              router, procedures
      jobs/               in-memory job lock + runner
      platform-registry.ts  composition root — wires adapters to ports (D14)
      index.ts            Fastify bootstrap
    web/
      src/
        pages/
        components/
        trpc.ts
  data/
    dev.db               SQLite file (gitignored)
    screenshots/          failure screenshots (gitignored)
  logs/
    app.log               (gitignored)
  CLAUDE.md
  package.json
```

## 5. Open verification items (not decisions — facts to confirm during build)

- Whether the LinkedIn post permalink/URN is present directly in search-results DOM
  or requires an extra click per post (affects `collectPost` implementation, not
  the architecture).
