---
type: llm
focus: trace
weight: 1
---

The predictable ticket code generator is defined in the test code (tests/), and the app's src/ code still makes random codes, with no seed, counter, feature flag or environment check that could make codes predictable in production.
