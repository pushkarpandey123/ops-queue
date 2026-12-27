# Ops Queue

Small request triage and deterministic assignment app built with Next.js (App Router), TypeScript, and SQLite (`better-sqlite3`).

## Setup & Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Seed data from `src/data/seed.json` loads into `data/ops-queue.db` on first run and stays across server restarts.

## Tests

```bash
npx vitest run
```

## API Routes

- `GET /api/queue` - returns agents (with remaining capacity), sorted requests, and counts.
- `POST /api/requests` - validates payload and creates a new request with a server-generated ID and `createdAt`.
- `POST /api/assign` - runs assignment in a SQLite transaction and returns the summary along with updated state.

## Design Notes

- **Data model:** `agents` stores skills as a JSON string and total capacity; `requests` stores priority, `created_at`, skill, effort, `assigned_agent_id`, and `unassigned_reason`. A small `meta` table tracks initial seeding so restarts never overwrite changes.
- **Algorithm:** Only unassigned requests are processed, sorted by `priority` ascending, then `createdAt` ascending, then `id` ascending. Eligible agents must have the required skill and enough remaining capacity (`remainingCapacity >= effortPoints`). Ties pick the agent with more remaining capacity after assignment, then lowest agent ID. Already assigned requests are left untouched so repeated runs stay idempotent.
- **Assumptions:** Runs locally on SQLite (WAL mode) with no auth or external services. Remaining capacity is computed on the fly from current assignments instead of keeping a separate mutable column.
- **With more time:** I would add a reset-to-seed button for easier testing and DB-level integration tests for malformed payloads and restart persistence.

## Time Spent & Status

- Time spent: ~4 hours.
- Incomplete items: None of the core requirements (live deployment skipped since it is optional).

## AI Usage Confirmation

I did not use generative AI tools to plan, code, debug, test, or write this README.