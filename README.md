# Twiggy Genie

Twiggy commerce API, MCP server and (next) ordering agent.

## Setup
Needs Node 22+ and MongoDB Atlas (placing orders uses transactions, so a standalone `mongod` won't work).

    npm install
    cp .env.example .env    # set MONGODB_URI
    npm run seed            # 120 restaurants, 3000 dishes; safe to re-run
    npm run dev             # API and MCP on :3000, web on :5173

`npm test` needs `MONGODB_URI_TEST` exported or in `.env`: a separate database with "test" in its name, **dropped on every run**.

## Deploy on Render
1. In Atlas, create a database user and allow Render to connect (Network Access; `0.0.0.0/0` if you have no fixed IP, with a strong password).
2. In Render choose New → Blueprint, select this repo, and set `MONGODB_URI`.
3. Seed once from your machine with the same `MONGODB_URI`: `npm run seed`.

Free instances may sleep when idle, so check the first-request delay before submitting.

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

## Feature status
Done: M1 (API only), M2, M3, M5 (commerce and MCP layer). Not yet: web UI, Genie agent (M4), evals (M6).

## AI usage log
- Claude: scaffold, models, seed, services, MCP server, tests and this README.
