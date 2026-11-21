# AI Workflow Builder

A visual workflow editor where every node is an **AI decision step that answers `YES` or `NO`**.
The graph is drawn with **React Flow**; execution runs through **Inngest** (one durable `step.run` per visited node).

```
Input ─► [Is this a support request?] ─YES─► Support Node
                     └────────NO────► [Is it about sales?] ─YES─► Sales Node
                                                        └─NO──► General Inbox
```

## Features
- **Editor**: add decision/outcome nodes, drag to connect from the green **YES** or red **NO** handle (one edge per handle), edit labels and prompts, delete with Backspace. Graph autosaves to `localStorage`.
- **Execution**: `POST /api/runs` sends an `workflow/run.requested` event → the `run-workflow` Inngest function walks the graph, one `step.run` per node (`node-<n>-<id>`), asks the LLM, parses a strict `YES`/`NO`, follows the matching edge, and records execution order.
- **Polish**: live node status (running / done / error), animated active edge + highlighted taken path, execution log panel, run history, JSON export/import, error handling (invalid model output throws → Inngest retries the step twice → run is marked failed), cycle guard (max 25 steps).

## Setup
```bash
npm install
cp .env.example .env.local      # add OPENAI_API_KEY for real LLM decisions
npm run dev                     # terminal 1 → http://localhost:3000
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest   # terminal 2 → http://localhost:8288
```
Open <http://localhost:3000>, press **Run via Inngest**, and watch the run in the Inngest dashboard at :8288 too.

### Environment
| Variable | Purpose |
|---|---|
| `OPENAI_API_KEY` | Enables real LLM decisions. **If unset the app uses a keyword-heuristic MOCK** (clearly flagged in the UI and logs) so the graph can be tried offline. |
| `OPENAI_MODEL` | Default `gpt-4o-mini`. |
| `INNGEST_DEV=1` | Use the local Inngest dev server. Set `INNGEST_EVENT_KEY` / `INNGEST_SIGNING_KEY` for production. |

`.env*` is git-ignored (only `.env.example` is committed).

## Structure
```
app/api/inngest/route.ts   Inngest serve endpoint
app/api/runs/              POST start run · GET /[id] poll run state
inngest/                   client + run-workflow function
lib/llm.ts                 OpenAI call, strict YES/NO parser, mock fallback
lib/graph.ts               traversal helpers + validation
lib/runStore.ts            in-memory run state
components/flow/           React Flow editor and custom nodes
components/ui/             shadcn-style primitives (hand-written)
```

## Known limitations (honest notes)
- **Run state is in memory** (`globalThis` map). It works because the Inngest dev server calls back into the same Next.js process; it will not survive restarts or work across serverless instances. Use Postgres/Redis for production.
- **Real OpenAI path is untested in the build environment** (no API key there). Everything else (Inngest dispatch, branching, UI) was verified end-to-end in mock mode; the OpenAI call is small and typed but should be smoke-tested with your key.
- shadcn's CLI could not reach ui.shadcn.com from the build sandbox, so the UI primitives are hand-written in shadcn's style rather than generated.
- Start node = the first node with no incoming edge.
