# Repeatable Laravel Rust tests

An agent skill that makes a [Laravel for Rust](https://laravel.com/rust) app's tests give the same responses on every run. That matters for:

- asserting on whole JSON bodies;
- snapshot tests;
- docs generated from tests, such as [Testimony](https://github.com/BleonaHalimi/testimony)'s.

| Skill | What it does |
| --- | --- |
| [`repeatable-laravel-rust-tests`](skills/repeatable-laravel-rust-tests/SKILL.md) | Finds what changes between runs, and fixes each source: random codes, new keys, clocks, auto-increment IDs, query and hash order, outside services, and state shared between parallel tests |

Every API it recommends was checked against the docs bundled with Laravel Rust 0.4 and 0.5, and tried in a real app. The checks found:

- `#[laravel::test]` seeds Faker from the test's name: the same values on three runs out of three, alone and with the whole suite;
- `str::random`, `str::uuid` and `str::ulid` aren't seeded;
- the service-swap example compiles and passes as written.

## Secure by design

The skill never makes an app less safe to get a stable test:

- **The predictable code generator lives only in the tests.** The app keeps one implementation, the random one, behind a trait. The test swaps in its own. Nothing predictable is compiled into the app, or hidden behind a feature flag or an environment check.
- **Security values stay random.** Reset tokens, API tokens, one-time codes, session IDs, signing keys and admission codes are out of scope. Tests assert on their shape instead.
- **No backdoors.** It never adds a route, header, query parameter, environment variable, config value or Cargo feature that changes what the app generates or skips a check, and never weakens authentication, validation or rate limits to pass a test.
- **The bundled script only reads.** `find-unrepeatable.mjs` reads the app's Rust files and prints where to look. It changes nothing, runs nothing and sends nothing anywhere.

See [SECURITY.md](SECURITY.md).

## Install

```shell
npx skills add BleonaHalimi/laravel-rust-repeatable-tests-skill
```

Or, in Claude Code, as a plugin:

```shell
claude plugin marketplace add BleonaHalimi/laravel-rust-repeatable-tests-skill
claude plugin install repeatable-laravel-rust-tests@laravel-rust-repeatable-tests-skill
```

## Find the sources in an app

```shell
node .agents/skills/repeatable-laravel-rust-tests/scripts/find-unrepeatable.mjs
```

Run it from the app's root, adjusting the path to wherever the skill is installed. Tried on five public apps, it found the very lines whose values made Testimony's docs change between runs: product slugs and order numbers in one shop API, ticket and order codes in a ticketing app.

## Layout

```text
skills/repeatable-laravel-rust-tests/
├── SKILL.md                         what is and isn't repeatable, and the fix for each
└── scripts/find-unrepeatable.mjs    lists the places in an app that make values that change
```

## Licence

MIT. See [LICENSE](LICENSE).
