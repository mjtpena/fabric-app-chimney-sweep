# Chimney Sweep

A weekday-aware cloud and Fabric cost drift detector with robust spike detection, tabular CUSUM creep tracking, known-change annotations, and month-end budget projections. It scores cost centres, never the people who own them.

![Screenshot](apps/chimney-sweep/docs/screenshot.png)


## This repository

```text
apps/chimney-sweep/   the app: React + Vite frontend, Rayfin data model (rayfin/), tests, demo walkthrough
shared/         shared package (@x10/shared): data store, sign-in runtime, UI kit, charts
tools/          deploy, seed, SQL and secrets-check scripts
```

Quick start (no Fabric tenant needed, runs in demo mode with sample data):

```bash
npm install
npm run dev
```

## The problem and rules

Cloud and Fabric capacity bills drift in three ways: a single-day runaway spike, a permanent level shift, and slow daily creep (such as log storage growing +1.2% per day). Flat "20% over average" rules false-alarm every Monday because weekday traffic differs from weekend traffic.

Chimney Sweep applies five transparent statistical rules (see `src/domain/config.ts`):
1. **Weekday-aware baseline:** median of the same weekday over the 8 weeks ending 7 days before the target day (guard gap), requiring ≥ 4 points. Scale is `1.4826 × MAD`, floored at 2% of expected.
2. **Iglewicz–Hoaglin spike:** one-sided modified z `M = 0.6745 × (x − median) / MAD`, flagging overspend at `M ≥ 3.5` (tightened to `M ≥ 3.0` during the 24 Dec – 2 Jan freeze window).
3. **Tabular CUSUM:** `S_t = max(0, S_{t−1} + z_t − 0.5)`, alarm at `S ≥ 5.0`. Positive rising residual slope without a spike is classified as `creep`; otherwise `level-shift`.
4. **Known-change annotations:** days within ±1 day are excluded from baselines; alerts within ±10 percentage points of `expectedDeltaPct` are created already `explained`.
5. **Month-end projection:** spend to date plus remaining days projected from the last 7 days' weekday-normalized run rate, naming the exact budget crossing date.

## What it looks like

A snowy rooftop skyline at dusk (SVG): one chimney per cost centre (width scaled by monthly budget) with a 28-day smoke plume blown gently right. Pale mist stays within the dotted expected band; soot-dark puffs mark drift; gold tags mark annotated changes. Includes five lenses (Today's z, Projection, Alert kind, Cost kind, CUSUM), Engineer/Owner view-as switch, Today panel, sortable List view fallback, and four tools: **Flue**, **Soot book**, **Sweep**, and **Draught gauge**.

## Prerequisites

- Microsoft Fabric Apps workload in a workspace on a Fabric capacity
- Workspace Edit permission
- Node.js 20+

## Run locally

```bash
# From repo root
npm install

# Demo mode with deterministic seed & persona switcher (port 5313)
npm run dev --workspace=@x10/chimney-sweep

# Connected to Fabric
npm run dev:fabric --workspace=@x10/chimney-sweep
```

## Deploy

```bash
cd apps/chimney-sweep
npx rayfin up --workspace-id <workspace-id>
```

## Seed

```bash
cd apps/chimney-sweep
npm run seed:fabric -- --admin-email you@org.com
```

## How it works

| Entity | Key fields | Row security |
| --- | --- | --- |
| `CostCentre` | `name`, `kind`, `team`, `budgetMonthly`, `createdBy` | Authenticated read/create; owner update/delete (`claims.sub.eq(item.createdBy)`) |
| `CostDay` | `centreId`, `day`, `amount`, `usageUnits?`, `createdBy` | Authenticated read/create; owner update/delete |
| `Annotation` | `centreId`, `day`, `label`, `expectedDeltaPct`, `createdBy` | Authenticated read/create; owner update/delete |
| `DriftAlert` | `centreId`, `detectedOn`, `kind`, `score`, `expected`, `actual`, `status`, `explanation?`, `resolvedBy?` | Authenticated read/create/update (`status`, `explanation`, `resolvedBy`); no delete; dismissal restricted to admin in domain |

## Known limits

- Admin-only dismissal of `DriftAlert` is enforced in `src/domain/store.ts` (`PermissionError`), as Rayfin RLS policies do not inspect app-level admin flags.
- Cost centres with fewer than 4 same-weekday points report insufficient history.

## Later

- Scheduled daily ingestion from Fabric Capacity Metrics and Azure Cost Management exports.

## Gallery

**Title:** 12 Days of Fabric Apps: Day 9.1 – Chimney Sweep

**Blurb:** Cloud bills rarely fail all at once—they spike on a runaway notebook, step up after a migration, or creep up a percent a day while everyone is on holiday. Built for AI at Work, Chimney Sweep turns fourteen cost centres into a snowy dusk skyline where each smoke plume plots twenty-eight days of spend against a weekday-aware baseline, Iglewicz–Hoaglin spike test, and tabular CUSUM detector. Annotate planned changes, replay thresholds, and spot budget crossings days ahead.

**Tags:** `Partner | 12 Days of Fabric Apps`

## License

MIT. See [LICENSE](LICENSE).
