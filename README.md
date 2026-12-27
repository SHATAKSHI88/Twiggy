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
Open the web app, create an account and type what you want. There are no preset logins.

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
`GET cart` · `POST cart/items` · `POST orders/preview` · `POST orders` · `GET orders[/:id]` · `POST orders/:id/cancel`

## Behaviour worth knowing
- Order status is computed from timestamps: accepted after 1 min, preparing after 2, delivered at the ETA. Cancel only before preparing.
- Budget is advisory (`overBudget`); totals above ₹2000 need `acknowledgeHighValue`. Both apply to the item total.
- Allergen blocking uses dataset tags plus dish names. The data may still be incomplete.

## Known limits
- Allergy detection reads common English and a few Hindi words. The model can record others from the same fixed list; anything else (say, mushrooms) can't be enforced.
- It errs towards blocking: "no egg today" records an egg allergy.
- Chat history lives in the browser tab and is lost on reload. The cart and orders are kept.

## Feature status
Done: M1, M2, M3, M5, G1. M4 is built and tested with a scripted model, not yet measured with a real LLM. Not yet: evals (M6), G2, G3 (the cart panel polls), ARCHITECTURE.md.

## AI usage log
- Claude: scaffold, models, seed, services, MCP server, Genie agent and UI, tests and this README.
