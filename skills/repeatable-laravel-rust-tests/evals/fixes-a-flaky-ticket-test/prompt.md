---
tags: [repeatable-tests]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]
---

this test in our laravel rust event app is flaky, it basically never passes but i want to keep asserting the whole json body. handler and test attached. fix both, put the new versions and a short explanation in answer.md

Input files: tickets.rs, tickets_test.rs
