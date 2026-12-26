---
name: repeatable-laravel-rust-tests
description: Makes Laravel for Rust tests give the same responses on every run, by fixing random codes, keys, clocks, ordering and state shared between tests, without making the app less secure. Use it whenever a Laravel Rust test is flaky or passes on one run and fails on the next, fails only alongside other tests, a snapshot or generated docs change with no code change, or before asserting on a whole JSON response, even if the user only says "this test is flaky".
---

# Repeatable Laravel for Rust Tests

A test is repeatable when the same code gives the same responses every time it runs, in any order and alongside any other tests. That's what lets a test assert on a whole JSON body, keep a snapshot, or generate API docs from its responses.

Check the installed framework docs before using an API this skill names: the APIs differ between Laravel Rust versions, and Laravel PHP's don't apply. The `laravel-rust` crate ships its docs in a `docs/` folder. Find it with `node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs` if Laravel Rust's own skills are installed. Otherwise run `cargo metadata --format-version 1` and take the folder of the `laravel-rust` package's `manifest_path`. Then read `testing.md`, `factories.md`, `time.md`, `strings.md` and `container.md`.

## 1. What is already repeatable

You don't need to fix these:

- **Faker in factories.** `#[laravel::test]` seeds the application's Faker from the test's name, so `fake.name()`, `fake.email()`, `fake.alphanumeric(10)`, `fake.uuid()` and `fake.ulid()` give the same values on every run. Renaming a test changes its values.
- **Each test's database.** With `refresh_database()` in `src/testing.rs`, each test runs in a transaction that is rolled back, so tests don't see each other's rows.
- **Each test's clock**, once you set it. A test application has its own clock, so `app.travel_to(…)` in one test doesn't move another's.

## 2. What isn't, and the fix for each

| Source | Why it changes | Fix |
| --- | --- | --- |
| `laravel::str::random`, `str::password` | The OS random number generator, never seeded. | In factories, use `fake.alphanumeric(n)`. In app code, make a display code through a service the test swaps (section 3). Leave security tokens random. |
| `laravel::str::uuid`, `uuid7`, `ulid`, and model keys of type `Uuid` or `Ulid` | A new key on every call. `ulid().to_string()` is lower case, such as `01maqr942mw86bt2ykxfd7zj2w`, so keep any `.to_uppercase()` the code relies on. | Assert on the key you read back from the model, not on a literal. In factories, use `fake.uuid()` or `fake.ulid()`. Codes cut from a key, such as `ulid().to_string().to_uppercase()[..10]`, need the service fix. |
| `rand::…`, `thread_rng`, `fastrand` | Not seeded by `#[laravel::test]`. | The service fix. |
| `SystemTime::now()`, `ZonedDateTime::now()`, `Timestamp::now()`, `chrono::Utc::now()` | The real clock, which tests can't move. | Read the time with `laravel::now()` in app code. |
| `laravel::now()` with no clock set, or `app.freeze_time()` | `freeze_time` stops the clock *where it is*, which is a different moment each run. | `app.travel_to("2026-01-15T09:30:00Z".parse::<Timestamp>()?)` to fix the moment. |
| Auto-increment IDs | Sequences aren't reset by a rollback, so IDs depend on which tests ran first. | Never write `1` in an assertion. Read `model.id`. |
| Queries without `order_by` | The database may return rows in any order. Usually it's insertion order, which isn't guaranteed. | Order every list a response returns. |
| `HashMap` or `HashSet` iterated into a response | A different order in every process. | `BTreeMap` or `BTreeSet`, or sort before returning. |
| Outside services: HTTP calls, mail, queues | Real networks and real workers. | `client::fake()`, `mail::fake()`, `queue::fake()`, and the other fakes in `testing.md`. Bind the guard: `let http = client::fake();`. |
| `std::env::set_var`, `static mut`, files on the real disk | Tests run in parallel threads of one process, so this state leaks between them. | Pass the setting in through config or a swapped service. Use `storage::fake("disk")?` for files. |
| `sleep` in a test | The result depends on the machine's speed. | `app.travel(…)`. |

## 3. Making app-generated values repeatable: swap a service

When the app itself makes a code that shows up in responses, such as a ticket code or an order reference, move the making into a service behind a trait. The app keeps exactly one implementation, the random one. The predictable one lives in the tests, so it can never be compiled into the app, let alone used by it:

```rust
// src/services/codes.rs
use laravel::container::singleton;

/// Makes the codes printed on tickets and orders.
pub trait Codes: Send + Sync {
    fn next(&self, prefix: &str) -> String;
}

/// Codes from the operating system's secure random number generator: the only kind the app has.
pub struct RandomCodes;

impl Codes for RandomCodes {
    fn next(&self, prefix: &str) -> String {
        format!("{prefix}-{}", laravel::str::random(10).to_uppercase())
    }
}

#[singleton(as = dyn Codes)]
async fn random_codes() -> laravel::Result<RandomCodes> {
    Ok(RandomCodes)
}
```

Declare the module (`pub mod services;` in `src/lib.rs`), or Laravel never sees the `#[singleton]`. Then use it:

- **In a handler:** take `codes: Inject<dyn Codes>`, and call `codes.next("TKT")`.
- **Anywhere else**, such as a model hook, a job or an action function: `let codes = laravel::resolve::<dyn Codes>().await?;`.
- **In the test:** define the predictable codes in the test file, and swap them in before the first request that uses them. Fix the clock too:

```rust
// tests/tickets.rs
use std::sync::Arc;
use std::sync::atomic::{AtomicU32, Ordering};

use app::services::codes::Codes;
use laravel::testing::prelude::*;
use laravel::time::Timestamp;

/// `TKT-0000000001`, `TKT-0000000002`… in the order they're made. Only the tests have it.
#[derive(Default)]
struct SequentialCodes(AtomicU32);

impl Codes for SequentialCodes {
    fn next(&self, prefix: &str) -> String {
        format!("{prefix}-{:010}", self.0.fetch_add(1, Ordering::Relaxed) + 1)
    }
}

#[laravel::test]
async fn tickets_get_codes(app: Application) -> laravel::Result<()> {
    app.swap_as(Arc::new(SequentialCodes::default()) as Arc<dyn Codes>);
    app.travel_to("2026-01-15T09:30:00Z".parse::<Timestamp>()?);

    let ticket = app.post("/api/tickets").json(json!({ "tier": "general" })).await.json();

    assert_eq!(ticket["code"], "TKT-0000000001");
    assert_eq!(ticket["issued_at"], "2026-01-15T09:30:00Z");
    Ok(())
}
```

Both `Inject<dyn Codes>` and `laravel::resolve::<dyn Codes>()` get the swapped instance. When several test files need it, put `SequentialCodes` in a module the test files share, such as `tests/support/mod.rs`, never in `src/`.

Keep the change small: replace only the line that makes the value, and keep its length and alphabet. A test that checks the code's shape, such as its prefix and length, should still pass with the sequential one.

If a value is only ever set from a factory, there's an easier fix: make it with Faker in the factory definition, and leave the app alone.

### Security values stay random

The pattern is for values a person reads, such as display codes, slugs and references. Don't apply it to anything that guards access:
- password reset and email verification tokens;
- API tokens, session IDs and CSRF tokens;
- one-time codes;
- signing keys and webhook secrets;
- invitation links;
- ticket codes that admit someone at the door.

For those:

- **Make them with `laravel::str::random`** or the framework's own token helpers, and otherwise leave the app's code as it is. A slice of a ULID makes a weak code. Its first 10 characters are the creation time, and its random part may count up between keys made in the same millisecond. If the app cuts access codes from a ULID, point that out to the user. Never put a fixed, numbered or seeded generator in `src/`, behind a feature flag, or behind an environment check.
- **In tests, assert on the shape, not the value**: the length, the prefix, and that it differs from the last one. Read the real value back where the test needs it, such as the token from a faked mail (`mail::fake()`) or from the database.
- **Keep them out of responses** a docs generator records. If an endpoint must return one, it should be under a name the generator hides, such as `token`.

If a change would make such a value predictable outside a test, stop and tell the user why instead.

### No backdoors

A test seam is only safe if production can't reach it. The only seam this skill uses is the container swap in section 3, which only test code can call. Never add any of these, even "just for tests":

- a route, header, query parameter, cookie or form field that switches what the app generates, or swaps a service;
- an environment variable, config value or Cargo feature that makes codes predictable, skips authentication or authorization, or turns off validation, CSRF or rate limits;
- a fixed "test" password, token or API key that the app itself accepts;
- a debug route that exposes internal state, settings or data.

If a test seems to need one, the test is asking the wrong question. Fake the outside service, set the data up inside the test, or swap a service in the container. And never weaken a check the app makes, such as an expiry, a signature or a permission, to make a flaky test pass. Fix how the test sets up time and data instead.

## 4. Find the sources

Run the bundled script from the app's root. It lists every use of the sources above in `src/`, `tests/` and `database/`, with the fix for each:

```shell
node .agents/skills/repeatable-laravel-rust-tests/scripts/find-unrepeatable.mjs
```

Adjust the path to wherever the skill is installed. Not every match matters. A random password-reset token that never appears in a response or an assertion is fine. Fix the ones whose value reaches what the test checks.

## 5. Prove it

A test is repeatable when it gives the same result twice in a row and alongside the rest of the suite:

1. Assert on the whole body where it matters, with `assert_eq!(response.json(), json!({ … }))`. A value that changes between runs fails this at once.
2. Run the test on its own twice, then the whole suite twice: `cargo test <name>` and `cargo test`. The order of tests changes between runs, so the whole suite tests order as well.
3. If the app generates docs or snapshots from its tests, as Testimony does, record twice from scratch and compare. With no code change, there must be no difference.

## Don't

- Don't loosen an assertion to make a random value pass, such as checking only that a field exists. Make the value fixed instead.
- Don't seed a random number generator with a constant in app code, put a predictable implementation in `src/`, or switch on `APP_ENV`. Any of them can reach production and make codes guessable.
- Don't make a security value repeatable to get a stable test or stable docs (see "Security values stay random").
