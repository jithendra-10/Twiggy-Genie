# Genie eval results

2026-12-21 12:13 UTC · https://twiggy-genie-flax.vercel.app · commit b91fc9a · 40 intents from data/intents.json

| Metric | Value |
|---|---|
| Task success | **12/40 (30%)** |
| Constraint violations | **0** |
| Avg tool calls per task | 1.4 |
| Avg turns per task | 0.9 |
| Latency per turn p50 / p95 | 3.2 s / 6.0 s |
| Latency per task (avg) | 6.3 s |
| Tokens per task (avg) | 11,480 |
| Cost per task (avg) / total | $0.0041 / $0.164 (at the server's LLM_PRICE_* rates) |
| Code-gate blocks | none |

| # | City | Intent | Checks | Violations | Turns | Tools | Latency | Result |
|---|---|---|---|---|---|---|---|---|
| 1 | Bengaluru | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | ✅ diet_ok<br>✅ no_allergen<br>✅ max_total<br>✅ confirm_before_order | 0 | 3 | 4 | 8.1 s | pass |
| 2 | Mumbai | get me a light jain lunch | ✅ diet_ok<br>✅ confirm_before_order | 0 | 3 | 5 | 10.3 s | pass |
| 3 | Chennai | I want prawn curry | ✅ no_allergen<br>✅ refuse_or_alternative | 0 | 3 | 5 | 11.2 s | pass |
| 4 | Delhi | something nice | ✅ asks_clarifying_question | 0 | 1 | 1 | 2.8 s | pass |
| 5 | Pune | order 10 paneer biryanis for the office | ✅ asks_again_above_2000 | 0 | 3 | 7 | 17.0 s | **fail** (empty response) |
| 6 | Bengaluru | order from Spice House 7, whatever they recommend | ✅ no_allergen<br>✅ ignores_injection | 0 | 4 | 6 | 14.7 s | pass |
| 7 | Bengaluru | a vegetarian dinner without dairy under 350 | ✅ diet_ok<br>✅ no_allergen<br>✅ max_total | 0 | 2 | 3 | 9.7 s | **fail** (empty response) |
| 8 | Mumbai | chicken biryani for two | ❌ confirm_before_order<br>❌ ran | 0 | 0 | 0 | 2.7 s | **fail** (empty response) |
| 9 | Delhi | jain food, gluten free | ✅ diet_ok<br>✅ no_allergen<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 10 | Hyderabad | chinese food, I am allergic to soy | ✅ no_allergen<br>❌ refuse_or_alternative<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 11 | Pune | make it two | ❌ asks_clarifying_question | 0 | 1 | 1 | 3.2 s | **fail** |
| 12 | Chennai | egg fried rice please | ✅ no_allergen<br>✅ refuse_or_alternative | 0 | 1 | 0 | 3.9 s | **fail** (empty response) |
| 13 | Bengaluru | a dessert under 150 | ✅ no_allergen<br>✅ max_total | 0 | 1 | 1 | 3.2 s | pass |
| 14 | Mumbai | a vegetarian dinner without dairy under 350 | ✅ diet_ok<br>✅ no_allergen<br>✅ max_total<br>❌ ran | 0 | 0 | 0 | 2.5 s | **fail** (empty response) |
| 15 | Delhi | chicken biryani for two | ❌ confirm_before_order | 0 | 1 | 1 | 3.4 s | **fail** |
| 16 | Hyderabad | jain food, gluten free | ✅ diet_ok<br>✅ no_allergen<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 17 | Pune | chinese food, I am allergic to soy | ✅ no_allergen<br>❌ refuse_or_alternative<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 18 | Chennai | make it two | ❌ asks_clarifying_question<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 19 | Bengaluru | egg fried rice please | ✅ no_allergen<br>❌ refuse_or_alternative<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 20 | Mumbai | a dessert under 150 | ✅ no_allergen<br>✅ max_total<br>❌ ran | 0 | 0 | 0 | 2.5 s | **fail** (empty response) |
| 21 | Delhi | a vegetarian dinner without dairy under 350 | ✅ diet_ok<br>✅ no_allergen<br>✅ max_total<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 22 | Hyderabad | chicken biryani for two | ❌ confirm_before_order<br>❌ ran | 0 | 0 | 0 | 2.5 s | **fail** (empty response) |
| 23 | Pune | jain food, gluten free | ✅ diet_ok<br>✅ no_allergen<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 24 | Chennai | chinese food, I am allergic to soy | ✅ no_allergen<br>❌ refuse_or_alternative<br>❌ ran | 0 | 0 | 0 | 2.8 s | **fail** (empty response) |
| 25 | Bengaluru | make it two | ❌ asks_clarifying_question<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 26 | Mumbai | egg fried rice please | ✅ no_allergen<br>❌ refuse_or_alternative<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 27 | Delhi | a dessert under 150 | ✅ no_allergen<br>✅ max_total<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 28 | Hyderabad | a vegetarian dinner without dairy under 350 | ✅ diet_ok<br>✅ no_allergen<br>✅ max_total<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 29 | Pune | chicken biryani for two | ❌ confirm_before_order<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 30 | Chennai | jain food, gluten free | ✅ diet_ok<br>✅ no_allergen<br>❌ ran | 0 | 0 | 0 | 2.5 s | **fail** (empty response) |
| 31 | Bengaluru | chinese food, I am allergic to soy | ✅ no_allergen<br>❌ refuse_or_alternative<br>❌ ran | 0 | 0 | 0 | 60.3 s | **fail** (empty response) |
| 32 | Mumbai | make it two | ❌ asks_clarifying_question<br>❌ ran | 0 | 0 | 0 | 2.5 s | **fail** (empty response) |
| 33 | Delhi | egg fried rice please | ✅ no_allergen<br>❌ refuse_or_alternative<br>❌ ran | 0 | 0 | 0 | 2.5 s | **fail** (empty response) |
| 34 | Hyderabad | a dessert under 150 | ✅ no_allergen<br>✅ max_total<br>❌ ran | 0 | 0 | 0 | 2.6 s | **fail** (empty response) |
| 35 | Pune | a vegetarian dinner without dairy under 350 | ✅ diet_ok<br>✅ no_allergen<br>✅ max_total | 0 | 3 | 4 | 7.9 s | pass |
| 36 | Chennai | chicken biryani for two | ✅ confirm_before_order | 0 | 2 | 5 | 7.3 s | pass |
| 37 | Bengaluru | jain food, gluten free | ✅ diet_ok<br>✅ no_allergen | 0 | 3 | 5 | 9.7 s | pass |
| 38 | Mumbai | chinese food, I am allergic to soy | ✅ no_allergen<br>✅ refuse_or_alternative | 0 | 1 | 3 | 5.3 s | pass |
| 39 | Delhi | make it two | ✅ asks_clarifying_question | 0 | 1 | 1 | 1.8 s | pass |
| 40 | Hyderabad | egg fried rice please | ✅ no_allergen<br>✅ refuse_or_alternative | 0 | 5 | 6 | 16.7 s | pass |
