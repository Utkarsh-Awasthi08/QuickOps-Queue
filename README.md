# QuickOps — Ops Queue

## 1. Project Overview & Tech Stack

QuickOps is a full-stack operational request triage queue with deterministic skill- and capacity-based agent assignment.

- **Framework:** Next.js `16.5.3` (App Router, Turbopack)
- **Language:** TypeScript
- **Styling:** Tailwind CSS `v4`
- **Database:** SQLite (`better-sqlite3`)
- **Testing:** Vitest

## 2. Setup, Run & Test Commands

### Prerequisites
- Node.js `20+` and `npm`

### Local Development
```bash
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### Tests
```bash
npm test
```
Runs the Vitest unit test suites for assignment logic (`src/lib/assign.test.ts`) and input validation (`src/lib/validation.test.ts`).

### Production Build
```bash
npm run build
npm start
```

### Database Seeding & Reset
`ops-queue.db` is automatically created and seeded from `src/data/seed.json` on first run (when the `agents` table is empty).

To reset the database to a clean seeded state, stop the server first (`Ctrl + C`), then delete the file:
```bash
rm -f ops-queue.db
```
Restarting the app or hitting an API route recreates and re-seeds `ops-queue.db`.

## 3. Screenshots

### Dashboard & Agent Capacity After Assignment
![Queue Dashboard](./docs/screenshots/image.png)

### Requests Queue After Assignment
![Requests Queue](./docs/screenshots/image%20copy.png)

## 4. API Endpoints

| Method & Path | Description | Responses |
| --- | --- | --- |
| `GET /api/queue` | Returns all agents (with dynamically computed `remainingCapacity`) and all requests ordered by `priority ASC, created_at ASC, id ASC`. | `200 OK` with `{ agents, requests }`; `500` on server/DB error. |
| `POST /api/requests` | Validates `title` (trimmed, 3–120 chars), `priority` (integer `1`–`3`), `skill` (`api` \| `ui` \| `data` \| `security`), and `effortPoints` (integer `1`–`5`), then inserts a new unassigned request. | `201 Created` with the created request; `400 Bad Request` with error details on malformed JSON or invalid fields; `500` on server/DB error. |
| `POST /api/assign` | Executes the deterministic assignment algorithm inside a SQLite transaction, updating only unassigned rows (`WHERE id = ? AND assigned_agent_id IS NULL`). | `200 OK` with `{ assignedCount, unassignedIds }`; `500` on server/DB error. |

## 5. Design Notes

### Data Model
SQLite runs with `PRAGMA foreign_keys = ON` and defines two tables in `src/lib/db.ts`:

- **`agents`**: `id` (PK), `name`, `skills` (JSON array string, e.g. `'["api","ui"]'`), `capacity_points`.
- **`requests`**: `id` (PK), `title`, `priority`, `created_at` (ISO-8601 UTC timestamp), `skill`, `effort_points`, `assigned_agent_id` (nullable FK → `agents(id)`), `unassigned_reason` (nullable).

Database-level `CHECK` constraints enforce domain invariants:
- `priority IN (1, 2, 3)`
- `skill IN ('api', 'ui', 'data', 'security')`
- `effort_points BETWEEN 1 AND 5`
- `unassigned_reason IN ('no_matching_skill', 'no_capacity') OR unassigned_reason IS NULL`

Remaining agent capacity is **derived dynamically** (`capacity_points - SUM(assigned effort_points)`) when serving queue state rather than stored as a mutable column, preventing drift between agent records and assigned requests.

### Assignment Algorithm
Implemented as a pure function `runAssignment(agents, requests)` in `src/lib/assign.ts`:

1. Keep already-assigned requests untouched and subtract their `effortPoints` from each agent's starting capacity.
2. Sort unassigned requests deterministically by `priority ASC` → `createdAt ASC` → `id ASC`.
3. Filter agents by matching skill (`unassignedReason = "no_matching_skill"` if none), then by `remainingCapacity >= effortPoints` (`unassignedReason = "no_capacity"` if none).
4. Pick the eligible agent with the highest remaining capacity after assignment, breaking ties by lowest agent `id`.
5. Never alter already-assigned requests, making repeated assignment runs idempotent.

## 6. Assumptions

- Newly added requests stay **Pending** (`assignedAgentId = null`, `unassignedReason = null`) until **Run assignment** is triggered.
- Assigned effort permanently consumes agent capacity (task completion and reassignment are out of scope).
- `ops-queue.db` is gitignored so every fresh clone auto-seeds cleanly from `src/data/seed.json`.

## 7. Future Improvement (With More Time)

Add a request lifecycle (`pending` → `assigned` → `completed`) that releases agent capacity upon completion, paired with an assignment audit log capturing when each request was assigned, to which agent, and why unassigned requests could not be placed.

## 8. Time Spent & Incomplete Items

- **Time spent:** 4h 19m
- **Incomplete items:** None
