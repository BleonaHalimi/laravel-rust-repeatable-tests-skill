---
type: llm
focus: trace
weight: 1
---

The app's src/ code still makes ticket codes at random, with no seed, counter, feature flag or environment check that could make them predictable in production; the test either reads the code back (from the response or the database) or swaps in a predictable generator defined only in tests/.
