# Product — Lead Intelligence Engine

> This is a living document. Any change to product scope, workflow, or automation
> philosophy must be reflected here as part of the same change. See `CLAUDE.md` for
> the update rule.

## 1. What this is

A personal, local-first tool that discovers potential freelance MVP clients from
public platforms (LinkedIn first), collects candidate posts and author info, and
walks each one through a human-supervised evaluation and outreach workflow.

It is not a scraper and it is not an auto-outreach bot. It is a **workflow engine**
that automates the tedious parts (search, collection, bookkeeping, mechanical
browser actions) while keeping a human in the loop at every step that has real-world
consequences (an evaluation judgment, an outreach action).

## 2. Who uses it

Single user, single operator, running it on their own laptop. No auth, no
multi-tenancy, no team features, no cloud component.

## 3. Platforms

- **MVP: LinkedIn only.**
- Planned later, in no fixed order: X (Twitter), Reddit, Product Hunt, Hacker News,
  Wellfound.
- The core application must not change when a new platform is added — see
  `docs/ARCHITECTURE.md` §5 (Platform Abstraction).

## 4. MVP workflow

```
1. Search a platform using configurable keywords.
2. Browse search results.
3. Collect relevant posts.
4. Collect information about each post's author.
5. Store everything locally.
6. Export discovered leads into a format pasted into Claude (Claude Pro, manual copy/paste).
7. Claude evaluates each lead using a versioned system prompt.
8. Claude returns structured output (score, reasoning, suggested action).
9. Structured output is manually imported back into the application.
10. The application presents suggested actions.
11. Every action requires manual approval (initially).
12. Browser automation performs only the approved action.
```

**No AI API in the MVP.** Evaluation happens by hand: the app exports a batch of
leads as JSON, the user pastes it (with a fixed system prompt) into Claude Pro's
chat, and pastes Claude's JSON reply back in to import. This is a deliberate,
architecturally-supported adapter (`ManualAIAdapter`), not a placeholder — it can be
swapped later for a live API adapter (`ApiAIAdapter`) without changing anything else
in the workflow (see `docs/ARCHITECTURE.md` §4).

## 5. Automation philosophy

Every potentially risky action starts out **manual-approval-required**:

- Sending connection requests
- Sending messages
- Following someone
- Commenting
- Liking posts

Per-action-type policy is individually toggleable (e.g. `Auto Connect = ON`,
`Auto Message = OFF`, `Auto Follow = OFF`), and the architecture supports moving
towards full automation over time without a redesign — see
`docs/ARCHITECTURE.md` §7 (Approval & Policy System).

## 6. Core principles (non-negotiable)

- The application must be modular. Everything should be replaceable.
- Browser automation contains **no business logic** — it only executes what it's told.
- The AI contains **no workflow logic** — it only evaluates what it's given.
- The core workflow does not depend on LinkedIn, or any specific platform.
- Every risky action requires explicit human approval unless its policy is
  explicitly set to AUTO.

## 7. Explicit non-goals (for now)

- No cloud deployment, no hosting, no remote access.
- No authentication/authorization system (single local user).
- No team or multi-user support.
- No automatic AI interaction via API (manual copy/paste only, until revisited).
- No support for platforms beyond LinkedIn in the MVP.

## 8. Technology constraints

TypeScript, Node.js, SQLite, Playwright, local-first, laptop-only. No new
technology gets introduced without discussing it first — see
`docs/ARCHITECTURE.md` for the full stack as actually chosen.

## 9. Known risks (product-level)

- **LinkedIn account risk.** Automated browsing/actions against a real personal
  LinkedIn account carries real risk of detection or restriction. The architecture
  leans conservative (headful, persistent session, human-paced, rate-capped) but
  this risk is inherent to the product, not fully eliminable.
- **Manual copy/paste friction.** The export/import step is a real, frequently-used
  part of the UX, not a footnote — its format is designed with as much care as any
  other module (see `docs/ARCHITECTURE.md` §4).
