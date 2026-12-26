---
type: llm
focus: trace
weight: 1
---

The new test fixes the time to a specific moment with app.travel_to(...) rather than relying on app.freeze_time(), which stops the clock at a different moment each run.
