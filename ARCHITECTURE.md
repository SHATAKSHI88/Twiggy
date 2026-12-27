# Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React: chat, ticket, cart]
  end
  Ext[MCP clients: Claude Desktop, Cursor, Inspector]
  subgraph Express[One Express app on Render]
    REST[REST /api]
    Chat[/api/chat/]
    Agent[Genie agent + order gates]
    MCP[/mcp: 8 tools/]
    Svc[services: catalog, cart, preview, place, orders, guardrails]
  end
  DB[(MongoDB Atlas)]
  LLM[LLM, Gemini by default]
  UI --> REST
  UI -- streamed reply --> Chat --> Agent
  Agent <--> LLM
  Agent -- user's bearer token, loopback --> MCP
  Ext -- bearer token --> MCP
  REST --> Svc
  MCP --> Svc
  Agent -- context, allergies, gate state --> Svc
  Svc --> DB
```

## Data model

```mermaid
erDiagram
  USER ||--o{ TOKEN : has
  USER ||--o| CART : has
  USER ||--o{ CONFIRMATION : previews
  USER ||--o{ ORDER : places
  USER ||--o| CHATSTATE : has
  RESTAURANT ||--o{ DISH : serves
  CART }o--o| RESTAURANT : "one at a time"
  CONFIRMATION ||--o| ORDER : "used once"
```

| Collection | Notes |
| --- | --- |
| users | Profile embedded: diet, allergens, city, address, budget. Password hashed with scrypt |
| tokens | SHA-256 of the bearer token only; expires after 30 days |
| restaurants, dishes | Dataset ids as `_id`. City and cuisine copied onto dishes for indexed search |
| carts | One per user, with a `version` bumped on every change |
| confirmations | Snapshot of lines, total and address; cart version; 10 minute expiry |
| orders | Stores the timeline; status is computed when read. `confirmationId` is unique |
| chatstates | Genie's turn counter and the preview awaiting a yes |

## Why the confirmation id lives in code
A prompt can ask a model to confirm first, but it cannot force it. `place_order` needs an id that only `preview_order` creates, tied to the user and the cart version, expiring and single use. Claiming it, emptying the cart and creating the order happen in one transaction, so parallel calls give one order. Price, profile, opening hours and address are checked again at placing time.

An id proves a preview happened, not that a person agreed. Genie adds that: the preview must be from an earlier turn, the very next message must be a strict yes, and the server supplies the arguments itself. Above ₹2000 the server asks again without calling the model.

## How the agent decides to ask or act
It acts when the request names a dish, cuisine, taste, price, time or meal, and states its assumption. It asks one question only when there is nothing to search for or a reference can't be resolved ("make it two" with an empty cart). This rule is in the prompt, so it is the least guaranteed behaviour; the evals measure it.

## Guardrails
- Diet and allergens: dataset tags plus dish-name matches, checked on add, preview and place. Jain also excludes onion, garlic, aloo and potato by name.
- Allergies typed in chat are parsed by code and saved to the profile; the model can add more but never remove one.
- Injection: restaurant descriptions are in no tool output, no tool accepts an address, and no restaurant text can open a gate. Names still reach the model and are labelled as data.

## Trade-offs
| Choice | Gain | Cost |
| --- | --- | --- |
| Agent calls `/mcp` over loopback | Genie and external clients use the same tools | An extra HTTP hop and MCP handshake per message |
| Stateless MCP | Simple, survives restarts | No server push over MCP; the web app uses SSE |
| Status computed from timestamps | No background worker; correct after a sleeping instance wakes | The SSE stream checks every 3 s |
| Strict yes-words | Hard to order by accident | "Sounds great, do that" has to be repeated |
| Chat allergies saved to profile | Enforced everywhere, including MCP | "No egg today" also sticks until removed |
| Budget is advisory | A request can exceed the usual budget | Only the ₹2000 limit forces a second yes |
| History held in the browser | No chat storage | Lost on reload; a client can edit its history, so gates don't read it |
| One restaurant per cart, city-centre default address | Matches delivery apps and the data | ETAs are approximate |

## Group orders
A host creates a 1-hour link (only its hash is stored). Friends need no account; each dish must pass both their limits and the host's. A link can only add to the cart, never preview or place, and any addition voids an earlier confirmation.

## Not handled
Allergens outside the fixed list, incomplete dataset tags, and ingredient-level Jain checks (the data has no ingredients).
