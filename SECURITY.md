# Security

## What this skill does

`repeatable-laravel-rust-tests` makes tests repeatable without making the app less safe:

- **No backdoors.** Its only test seam is a container swap that only test code can call. It forbids anything production could reach: a route, header, query parameter, cookie, environment variable, config value or Cargo feature that changes what the app generates or skips its checks.
- **Security values stay random.** Reset tokens, API tokens, one-time codes, session IDs, signing keys and admission codes are never made predictable. Tests assert on their shape instead.
- **No weakened checks.** It never loosens authentication, validation, expiry, signatures or rate limits to make a test pass.

## What its script does

`scripts/find-unrepeatable.mjs` reads the `.rs` files under an app's `src/`, `tests/` and `database/`, and prints matches. It writes nothing, runs no other program and makes no network request. It uses only Node's built-in `fs` and `path` modules.

## Reporting a problem

If the skill or its script could lead to a weakened app or anything harmful, please report it privately through GitHub's **Report a vulnerability** button on this repository's Security tab, rather than in a public issue.
