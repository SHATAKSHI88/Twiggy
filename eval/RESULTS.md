# Eval results

Model `gemini-3.5-flash-lite`, run 2026-12-27, opening hours checked at 2026-12-27T07:30:00.000Z.

| Metric | Result |
| --- | --- |
| Intents run | 25 |
| Task success | 24/25 (96%) |
| Constraint violations | 1 |
| Average tool calls per intent | 5.4 |
| Latency per intent (median / mean) | 22.5 s / 28.9 s |
| Tokens (input / output) | 567065 / 5716 |
| Estimated cost at paid list price | $0.1844 total, $0.0074 per intent |

## Failures

- #20 "a dessert under 150": total 270 above 150
