# Twiggy Genie — spec (AI Engineer Build, Round 2). Deadline: Sun 27 Dec 2026, 11:59 PM IST.

## Overview
Twiggy, a food delivery app in 6 cities, wants users to order from any MCP-capable assistant or its own chat ("order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian") and the agent must get it right, safely, every time. Build: a Twiggy commerce backend, the Twiggy MCP server, and Genie, a web agent using the same MCP tools.

## Architecture expected
- Commerce API: restaurants, menus, carts, orders, order-status simulator. Seeded from the dataset.
- MCP server: remote (Streamable HTTP), authenticated per user.
- Genie web app: streaming chat, visible tool calls, live cart panel.

## Required contract (tests use it)
- `POST /api/eval/token` with `{"diet": "veg"|"jain"|"eggetarian"|"nonveg", "allergens": [...], "city": "...", "budget": 500}` creates a fresh user with that profile and returns `{"token": "..."}`, usable as the MCP bearer token.
- MCP tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order` (returns a confirmation id), `place_order` (requires that id), `track_order`, `cancel_order`.
- MCP endpoint at `/mcp`, bearer token per user. README explains how to get a test token.
- GitHub repo public, created after 21 Dec.

## Mandatory
- **M1 Auth and profile:** sign up, log in; profile with address, diet (veg, non-veg, Jain), allergens, default budget. Every cart and order belongs to one user.
- **M2 Commerce API:** search filters (cuisine, veg, price, rating, delivery ETA = prep time + distance-based travel), menus, carts, order lifecycle PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED driven by a simulator. Closed restaurants can't take orders.
- **M3 MCP server:** tools above with typed input and output schemas, per-user auth, working from a real client (Claude Desktop, Cursor, MCP Inspector). `place_order` must never succeed without a valid, unexpired confirmation id from `preview_order`.
- **M4 Genie agent:** natural-language ordering on the same tools. Multi-turn ("make it two", "swap the paneer for something less spicy"). Asks one clarifying question when ambiguous. Always shows a cart preview and waits for "yes" before ordering.
- **M5 Guardrails in code, not just the prompt:** never adds a dish with the user's allergen, never breaks their diet, asks again above ₹2,000, ignores instructions hidden in restaurant data.
- **M6 Evals:** script running at least 25 sample intents end to end; reports task success, constraint violations, average tool calls, latency, cost. Results in README.

## Good to have
G1 streaming replies with readable tool-call trace. G2 preference memory from past orders. G3 live order tracking pushed into chat (SSE/WebSocket).

## Bonus
Voice ordering, Hinglish, group orders via shared link, time/weather suggestions.

## Scoring
Auth and data model 10 · Commerce API 15 · MCP server 20 · Agent quality 20 · Guardrails 15 (hidden allergen, diet, budget, injection traps) · Evals 10 · Engineering 10 (deployment, README, ARCHITECTURE.md, code quality, tests) · Bonus +30. Hidden tests run 15 ordering tasks against the MCP server.

## Submission
Public repo link; live link working until 31 Jan; 3-line summary. README.md: setup, .env.example, test logins, feature status, AI usage log. ARCHITECTURE.md: diagram, data model, trade-offs. No secrets in repo or history. Walkthrough asks: why the confirmation id lives in code, how the agent decides to ask vs act, one eval failure and the fix.
