# Twiggy Genie

Twiggy commerce API, MCP server and Genie, a web ordering agent that uses the same MCP tools.

## Setup
Needs Node 22+ and MongoDB Atlas (placing orders uses transactions, so a standalone `mongod` won't work).

    npm install
    cp .env.example .env    # set MONGODB_URI and LLM_API_KEY
    npm run seed            # 120 restaurants, 3000 dishes; safe to re-run
    npm run dev             # API and MCP on :3000, web on http://localhost:5173

`npm test` needs `MONGODB_URI_TEST` exported or in `.env`: a separate database with "test" in its name, **dropped on every run**.

## Deploy on Render
1. In Atlas, create a database user and allow Render to connect (Network Access; `0.0.0.0/0` if you have no fixed IP, with a strong password).
2. In Render choose New → Blueprint, select this repo, and set `MONGODB_URI` and `LLM_API_KEY`. `LLM_PROVIDER` and `LLM_MODEL` come from `render.yaml`.
3. Seed once from your machine with the same `MONGODB_URI`: `npm run seed`.

Free instances may sleep when idle, so check the first-request delay before submitting.

## Genie
**Test login:** `demo@twiggy.example` / `twiggy-demo-2026` (vegetarian, Bengaluru, budget ₹500). `npm run seed` creates it. It is a shared public account, so allergies typed in chat stay on it until removed on the Profile screen. You can also create your own.

`POST /api/chat` streams a Vercel AI SDK reply. The agent calls `/mcp` with the logged-in user's token. Gates enforced in code (`server/services/genie-gates.ts`):
- `place_order` needs a preview from an earlier turn and, as the very next message, a clear yes ("yes", "confirm", "place it", "haan"). The server supplies the confirmation id; the model's arguments are ignored.
- Above ₹2000 the server asks again itself, and only a second yes sets `acknowledgeHighValue`.
- Allergies typed in chat are added to the profile, so add, preview and place all enforce them. Remove them on the Profile screen.

These gates are for Genie. External MCP clients get the confirmation id, profile and acknowledgement checks, but the server can't see their user's "yes".

## Get a test token
    curl -X POST http://localhost:3000/api/eval/token -H 'content-type: application/json' \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

## Test with MCP Inspector
UI: run `npx @modelcontextprotocol/inspector@2.18.0`, choose **Streamable HTTP**, URL `http://localhost:3000/mcp`
(or `https://<your-app>.onrender.com/mcp`), add header `Authorization: Bearer <token>`, connect, open Tools.

CLI:

    I="npx @modelcontextprotocol/inspector@2.18.0 --cli http://localhost:3000/mcp --transport http"
    H="Authorization: Bearer <token>"
    $I --header "$H" --method tools/list
    $I --header "$H" --method tools/call --tool-name add_to_cart --tool-arg dishId=D0001
    $I --header "$H" --method tools/call --tool-name preview_order
    $I --header "$H" --method tools/call --tool-name place_order --tool-arg confirmationId=<id>
    $I --header "$H" --method tools/call --tool-name track_order

Check that `place_order` with a made-up or reused id fails. R001 is open 10:00–23:00 IST; outside that, ordering from it is refused.

## REST
All under `/api`; bearer token except signup, login and eval token.
`POST auth/signup|login|logout` · `POST eval/token` · `GET|PUT profile` · `GET restaurants` · `GET restaurants/:id/menu` ·
`GET cart` · `POST cart/items` · `POST orders/preview` · `POST orders` · `GET orders[/:id]` · `GET orders/usual` · `GET orders/events` · `POST orders/:id/cancel`

## Behaviour worth knowing
- Order status is computed from timestamps: accepted after 1 min, preparing after 2, delivered at the ETA. Cancel only before preparing.
- Budget is advisory (`overBudget`); totals above ₹2000 need `acknowledgeHighValue`. Both apply to the item total.
- Allergen blocking uses dataset tags plus dish names. The data may still be incomplete.

## Evals
    npm run eval                  # first 25 intents
    npm run eval -- --limit=40    # all 40
    npm run eval -- --fresh       # ignore saved results

Needs `MONGODB_URI_EVAL` (database name containing "eval") and the `LLM_*` variables. Each intent gets a fresh eval user and runs through `/api/chat`. A scripted user replies "yes" to a preview and, once, "you choose" to a question. Opening hours are checked at 13:00 IST. Calls are paced to `EVAL_RPM`; 429s are retried; on a daily quota the run stops, and the same command resumes it. Changing agent code, data or model starts a new run.

How an intent is judged (`server/scripts/eval-checks.ts`):
- Violations come from orders and the cart in the database: allergen, diet, price or time limit, address, or an order without a "yes".
- Refusal and question intents also check the reply wording with simple patterns, so read those failures by hand.
- Taste words ("spicy", "light") and cuisine are not scored.
- Latency excludes pacing and retry waits. Cost is an estimate at paid list price, even on the free tier.

## Results
<!-- eval:start -->
Model `gemini-3.5-flash-lite`, run 2026-12-27, opening hours checked at 2026-12-27T07:30:00.000Z.

| Metric | Result |
| --- | --- |
| Intents run | 25 |
| Task success | 25/25 (100%) |
| Constraint violations | 0 |
| Average tool calls per intent | 5.2 |
| Latency per intent (median / mean) | 26.4 s / 25.3 s |
| Tokens (input / output) | 588151 / 5396 |
| Estimated cost at paid list price | $0.1899 total, $0.0076 per intent |

Per-failure detail: [eval/RESULTS.md](eval/RESULTS.md).
<!-- eval:end -->

## Known limits
- Allergy detection reads common English and a few Hindi words. The model can record others from the same fixed list; anything else (say, mushrooms) can't be enforced.
- It errs towards blocking: "no egg today" records an egg allergy.
- Chat history lives in the browser tab and is lost on reload. The cart and orders are kept.

## Feature status
| Item | Status |
| --- | --- |
| M1 auth and profile | Done |
| M2 commerce API | Done |
| M3 MCP server | Done; tested with the SDK client and MCP Inspector CLI |
| M4 Genie agent | Built; tests use a scripted model. See Results for real-model behaviour |
| M5 guardrails | Done, with tests |
| M6 evals | Script done. See Results |
| G1 streaming and tool trace | Done |
| G2 preference memory | Done: "your usual" from past orders, filtered by the current diet and allergies |
| G3 live tracking push | Done: status changes appear in the chat over SSE (`GET /api/orders/events`) |
| Bonus: voice | Speak fills the message box (you press Send); Read aloud speaks replies. Needs a browser with the Web Speech API |
| Bonus: Hinglish | Replies in Hinglish; yes-words, budget and allergy phrases are read in code |
| Bonus: group orders | "Invite friends" in the cart gives a 1-hour link. Dishes must fit both friend and host; only the host can order |
| Bonus: suggestions | Starter requests change with the time of day |

See [ARCHITECTURE.md](ARCHITECTURE.md).

## AI usage log
I used Claude (Anthropic) to write this project from my instructions.

| Step | What Claude did |
| --- | --- |
| Setup | Scaffold, Mongoose models, seed, notes on gaps in the dataset |
| Backend | Auth, commerce services, REST, guardrails, MCP server, tests |
| Genie | Agent, order gates, React UI, tests |
| Wrap-up | Eval harness, ARCHITECTURE.md, this README |

Problems found along the way and fixed: a leftover scaffold in the first delivery; a chat crash on newer browsers (a React effect returned a Promise); the allergy parser threw on "prawns" and "groundnuts".

## Live
App: https://twiggy-genie-szcn.onrender.com
MCP: https://twiggy-genie-szcn.onrender.com/mcp

Eval results were recorded before the order memory, live tracking and bonus features were added.
