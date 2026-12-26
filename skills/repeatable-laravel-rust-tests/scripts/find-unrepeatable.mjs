// Lists the places in a Laravel for Rust app that make values which differ between test runs.
//
//   node find-unrepeatable.mjs [app directory]
//
// It reads the Rust files under src/, tests/ and database/, and prints each match with the
// reason it can change and what usually fixes it. It's a list of places to look, not a verdict:
// a random token that never reaches a response or an assertion is fine.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? '.');

const checks = [
    {
        kind: 'random strings',
        pattern: /\bstr::(random|password)\s*\(/,
        why: 'a new value from the OS random number generator on every call',
        fix: 'in a factory, use Faker (`fake.alphanumeric(10)`), which #[laravel::test] seeds; in app code, a display code can come from a service the test swaps (SKILL.md section 3). A token that guards access stays random: assert on its shape instead',
    },
    {
        kind: 'new UUIDs and ULIDs',
        pattern: /\bstr::(uuid7?|ulid)\s*\(|\bUuid::new_v[47]\s*\(|\bUlid::(new|generate)\s*\(/,
        why: 'a new key on every call; a slice of one, or one made upper case, looks like a random code',
        fix: 'in a factory, use `fake.uuid()` or `fake.ulid()`; keep whole keys whole; fix codes cut from a key as for random strings',
    },
    {
        kind: 'other random numbers',
        pattern: /\brand::|\bthread_rng\s*\(|\bfastrand::|\bOsRng\b|\bgetrandom\b/,
        why: 'not seeded by #[laravel::test]',
        fix: 'pass the random source in through a service, or use Faker in factories',
    },
    {
        kind: 'clocks the tests can\'t move',
        pattern: /\b(SystemTime|ZonedDateTime|Zoned|Timestamp)::now\s*\(|\b(Utc|Local)::now\s*\(/,
        why: 'reads the real clock, so app.travel_to(…) and app.freeze_time() don\'t reach it',
        fix: 'read the time with `laravel::now()`; in tests, `app.travel_to(fixed time)`',
    },
    {
        kind: 'hash order',
        pattern: /\bHash(Map|Set)\s*(<|::)/,
        why: 'iterates in a different order in every process. Usually fine: it only matters when a response or an assertion is built by iterating one',
        fix: 'where one is iterated into a response, use BTreeMap or BTreeSet, or sort first',
        only: 'src',
        byFile: true,
    },
    {
        kind: 'waiting in tests',
        pattern: /\b(tokio::time::sleep|std::thread::sleep|thread::sleep)\s*\(/,
        why: 'makes the result depend on how fast the machine is',
        fix: 'move the clock with `app.travel(…)` instead of sleeping',
        only: 'tests',
    },
    {
        kind: 'process-wide state in tests',
        pattern: /\benv::set_var\s*\(|\bstatic\s+mut\b/,
        why: 'tests run in parallel threads of one process, so one test\'s value leaks into another',
        fix: 'pass the setting in through config or a swapped service; keep state inside the test',
        only: 'tests',
    },
];

function rustFiles(directory) {
    let entries;
    try {
        entries = readdirSync(directory);
    } catch {
        return [];
    }
    return entries.flatMap((name) => {
        const full = path.join(directory, name);
        if (name === 'target' || name === 'node_modules' || name.startsWith('.')) return [];
        if (statSync(full).isDirectory()) return rustFiles(full);
        return name.endsWith('.rs') ? [full] : [];
    });
}

const found = new Map(checks.map((check) => [check, []]));

for (const top of ['src', 'tests', 'database']) {
    for (const file of rustFiles(path.join(root, top))) {
        const lines = readFileSync(file, 'utf8').split(/\r?\n/);
        lines.forEach((line, index) => {
            const code = line.replace(/\/\/.*$/, '');
            for (const check of checks) {
                if (check.only && check.only !== top) continue;
                if (check.pattern.test(code)) {
                    const where = path.relative(root, file).split(path.sep).join('/');
                    found.get(check).push(`${where}:${index + 1}: ${line.trim()}`);
                }
            }
        });
    }
}

let total = 0;
for (const [check, matches] of found) {
    if (matches.length === 0) continue;
    total += matches.length;
    console.log(`## ${check.kind} (${matches.length})`);
    console.log(`Why: ${check.why}.`);
    console.log(`Fix: ${check.fix}.`);
    console.log('');
    if (check.byFile) {
        const perFile = new Map();
        for (const match of matches) {
            const file = match.slice(0, match.indexOf(':'));
            perFile.set(file, (perFile.get(file) ?? 0) + 1);
        }
        for (const [file, count] of perFile) console.log(`  ${file} (${count})`);
    } else {
        for (const match of matches) console.log(`  ${match}`);
    }
    console.log('');
}

console.log(total === 0
    ? `Nothing found in ${root}. Values can still change between runs through the database or outside services: see SKILL.md.`
    : `${total} places to look at in ${root}.`);
