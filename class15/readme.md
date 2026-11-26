# Day 15 — Node.js Fundamentals

**Session length:** ~2.5–3 hours
**Goal of today:** Run JavaScript **outside the browser**. Same language, new runtime: no `document`, no `window`, but files, folders and the operating system are now in reach. You'll learn the event-driven model, the two module systems, npm as a real tool, and the `fs` / `path` / `os` built-ins — then build a **CLI script** that reads a JSON file, filters it, and writes a new one.

> **What changed since Day 14.** Everything so far ran in a browser tab: React rendered, `fetch` spoke HTTP, and
> `localStorage` was your database. Today the same JS runs from a terminal with no DOM at all — and gains
> privileges the browser never gives it (read any file, write any file).
>
> **How this connects forward.** Day 16 is Express — a Node program that listens on a port. Today's `fs`/`path`
> skills become reading configs and writing logs; `package.json` + scripts is how every backend project starts.
> npm has been in every project since Day 7 — today you finally learn what it does.

---

## 1 · The one idea — same language, different runtime

JavaScript is a language; a **runtime** is the environment that executes it. The browser and Node run the same
syntax against very different APIs:

| | Browser | Node.js |
| --- | --- | --- |
| Global object | `window` / `document` | `globalThis` (`global`) |
| UI | DOM, events, CSS | **none** — no HTML, no `alert` |
| Files | sandboxed, downloads only | `fs` — read/write anywhere the user can |
| Network | `fetch`, XHR (CORS-limited) | `http`/`https`, raw sockets, no CORS |
| Storage | `localStorage`, IndexedDB | files, databases, memory |
| Entry point | `<script>` / `main.jsx` | `node file.js` |
| Packages | `<script src>` / bundler | **npm** → `node_modules` |

```text
your JS  ──►  browser runtime  ──►  DOM + fetch + localStorage
    └────►  Node runtime     ──►  fs + path + http + process
```

That's why `document.querySelector` throws in Node and `require` throws in the browser (until a bundler
translates it). The language is the same; the toolbox around it changes.

```bash
node --version     # v22.x or newer is expected for this course
node               # opens the REPL — a scratchpad; .exit to leave
node -e "console.log(process.version)"
```

---

## 2 · The runtime model — event loop, non-blocking I/O

Node runs your JS on **one thread**. That sounds like a limitation until you see what it does with waiting:

```js
// conceptual — the shape you'll meet in every Node program
import { readFile } from "node:fs/promises";

console.log("1 · before");

readFile("data.json", "utf8")
  .then((text) => console.log("3 · file loaded", text.length));

console.log("2 · after the call");
```

Output: `1`, `2`, `3`. The file read is handed to the OS, and your thread keeps going. When the data is ready,
the callback is queued and runs. That is **non-blocking I/O**:

```text
   call stack (your JS, one thread)
        │  readFile(...) ──► OS / libuv thread pool ──► disk
        │  keeps running        (work happens off-thread)
        ▼
   event loop ◄── "done, here's the data" ── callback queued
```

| Model | While waiting for a file/network | Cost |
| --- | --- | --- |
| blocking (`readFileSync`) | the whole program freezes | simple, fine for scripts |
| **non-blocking** (`readFile`) | other requests keep being served | the reason Node scales |

You already know this shape from Day 4 (microtasks vs macrotasks) and Day 10 (`useEffect` + cleanup). Same
queue, seen from the other side.

Three practical rules:

1. **`Sync` functions (`readFileSync`) are for scripts and startup** — never inside a server request handler. One
   blocked handler blocks *every* user.
2. **Errors arrive asynchronously too** — a missing file doesn't throw at the call site; it rejects the promise.
   `try/catch` around an `await`, or `.catch()`.
3. **You don't manage threads.** No `Thread`, no locks — just don't do long CPU work (a 2-second `for` loop)
   in a request path; that *does* block everyone. (Node has `worker_threads` for that; out of scope today.)

---

## 3 · Your first script — arguments, exit codes, output

```js
// hello.js
const name = process.argv[2] ?? "world";
console.log(`Hello, ${name}!`);
```

```bash
node hello.js            # Hello, world!
node hello.js Nischal    # Hello, Nischal!
```

`process` is Node's "about this program" object:

| Piece | Meaning |
| --- | --- |
| `process.argv` | `[nodePath, scriptPath, ...yourArgs]` — **your** args start at index 2 |
| `process.env` | environment variables (`process.env.NODE_ENV`) |
| `process.cwd()` | the folder you ran the command **from** (not the script's folder!) |
| `process.exit(code)` | stop now — `0` = success, non-zero = failure |
| `process.stdout` / `process.stderr` | normal output vs error output (redirectable separately) |

A CLI is a function with an exit code. Scripts that "work" but always exit `0` break CI and chained commands:

```js
if (!fileExists) {
  console.error(`Missing file: ${file}`);
  process.exit(1);          // the shell, npm, and CI all read this
}
```

`console.error` writes to **stderr**, `console.log` to **stdout** — that's how `node script.js > out.json`
can capture data while errors still reach the terminal.

---

## 4 · Two module systems — CommonJS vs ES modules

Node has two ways to split code across files, and they don't mix freely:

```js
// ── CommonJS (CJS) — Node's original system, still everywhere ──
const fs = require("node:fs");
const { helper } = require("./helper");        // .js optional
module.exports = { doThing };                  // or module.exports = doThing

// ── ES modules (ESM) — the browser/Days 7–14 system ──
import fs from "node:fs";
import { helper } from "./helper.js";          // extension REQUIRED
export { doThing };                            // or export default doThing
```

| | CommonJS | ES modules |
| --- | --- | --- |
| Syntax | `require` / `module.exports` | `import` / `export` |
| File extension | `.cjs`, or `.js` by default | `.mjs`, or `.js` with `"type": "module"` |
| Loaded | at runtime, synchronously | statically parsed before running |
| Extension in path | optional | **required** (`./helper.js`) |
| Top-level `await` | ❌ (needs an async wrapper) | ✅ |
| `__dirname` | available | ❌ — use `import.meta.dirname` |
| Tree-shaking (bundlers) | poor | good |

**Pick one per project.** A React/Vite project is already ESM. For a Node CLI, add this to `package.json`:

```json
{ "type": "module" }
```

Then every `.js` file is ESM, and `import` works like it did on Day 7. If you omit it, `.js` is CJS and
`import` fails with `Cannot use import statement outside a module` — the single most common Day 15 error.

```js
// ESM path helpers — no __dirname here
import path from "node:path";

const here = import.meta.dirname;                  // Node 20.11+ — the script's folder
const dataFile = path.join(here, "data", "products.json");
```

Why the fuss about `__dirname`? **Relative paths resolve from `process.cwd()`** — where you typed the
command — not from the script. `node scripts/filter.js` and `cd scripts && node filter.js` would otherwise
read different files. Anchor to `import.meta.dirname` (or `path.resolve(...)`) and the script works from anywhere.

---

## 5 · npm — `package.json` is the project's ID card

Since Day 7 you've typed `npm install` and `npm run dev`. Here's what actually happened:

```bash
npm init -y                 # create package.json with defaults
npm install express         # dependency  → "dependencies"   (needed at runtime)
npm install -D nodemon      # dev tool    → "devDependencies" (needed while building)
npm install                 # no name? install everything listed in package.json
npm uninstall express
npm run dev                 # runs the "dev" script from package.json
npx cowsay hi               # run a package's binary WITHOUT installing it globally
```

```json
{
  "name": "product-cli",
  "version": "1.0.0",
  "type": "module",
  "main": "index.js",
  "scripts": {
    "start": "node index.js",
    "filter": "node scripts/filter.js --category gear",
    "test": "node --test"
  },
  "dependencies": { "express": "^5.1.0" },
  "devDependencies": { "nodemon": "^3.1.0" }
}
```

| File / folder | In git? | Why |
| --- | --- | --- |
| `package.json` | ✅ | the manifest — name, scripts, dependency list |
| `package-lock.json` | ✅ | exact resolved versions → **reproducible installs** |
| `node_modules/` | ❌ **never** | huge, regenerable with `npm install` |
| `.env` / `.env.local` | ❌ | machine-specific values |

`.gitignore` for every Node project from today on:

```gitignore
node_modules/
.env
.env.local
dist/
```

Semver, decoded — `"express": "^5.1.0"`:

```text
5 . 1 . 0
│   │   └─ patch: bug fixes
│   └───── minor: new features, backwards-compatible
└───────── major: breaking changes

^5.1.0  → allow 5.x.x (minor + patch), never 6.0.0
~5.1.0  → allow 5.1.x (patch only)
5.1.0   → exactly this version
```

`npm install` picks the newest version allowed by the range; the lockfile records what it actually picked.
That's why deleting `package-lock.json` "to fix things" is usually the wrong move — it makes builds drift.

---

## 6 · Built-ins — `fs`, `path`, `os`

Node ships modules you never install. The `node:` prefix makes that obvious (and avoids clashing with an npm
package of the same name).

### `node:fs/promises` — files and folders

```js
import { readFile, writeFile, mkdir } from "node:fs/promises";

const text = await readFile("products.json", "utf8");   // ALWAYS pass "utf8" for text
const data = JSON.parse(text);                          // text → JS objects

await writeFile("out.json", JSON.stringify(data, null, 2), "utf8"); // overwrites!
await mkdir("output", { recursive: true });             // no error if it exists
```

| Call | Does | Gotcha |
| --- | --- | --- |
| `readFile(path, "utf8")` | returns a string | without `"utf8"` you get a `Buffer` (bytes) |
| `writeFile(path, data)` | creates **or overwrites** | no "append" safety net; check before clobbering |
| `appendFile(path, data)` | adds to the end | creates the file if missing |
| `mkdir(path, { recursive: true })` | creates folders | without `recursive`, parent must exist |
| `readdir(path)` | lists names | returns strings, not full paths |
| `access(path)` | does it exist / can I read it? | rejects if not |

Prefer `node:fs/promises` for new code. The older callback API (`fs.readFile(path, cb)`) still exists in
tutorials — recognize it, don't start there.

### `node:path` — build paths that work on Windows *and* Linux

```js
import path from "node:path";

path.join("data", "products.json");      // data\products.json on Windows, data/products.json on Linux
path.resolve("data", "products.json");   // absolute path from cwd
path.basename("/a/b/products.json");     // "products.json"
path.extname("products.json");           // ".json"
path.dirname("/a/b/products.json");      // "/a/b" (POSIX) — platform-aware
```

**Never** concatenate with `"/"` or `"\\"` by hand — one of them breaks on the other OS. `path.join` for
relative pieces, `path.resolve` when you need absolute.

### `node:os` — about the machine

```js
import os from "node:os";

os.platform();     // "win32" | "linux" | "darwin"
os.cpus().length;  // core count
os.homedir();      // C:\Users\You
os.tmpdir();       // temp folder — good for scratch files
```

Useful for diagnostics ("this script needs at least 4 cores"), not something you'll reach for daily.

---

## 7 · Practice — the CLI filter script

**Time:** 90–120 min · **Deliverable:** a `product-cli` repo where one command reads a JSON file, filters
records, and writes the result — pushed via PR. Same data shape as Day 13, no browser in sight.

```bash
mkdir product-cli && cd product-cli
npm init -y
npm pkg set type=module          # or edit package.json by hand
mkdir data scripts
git init
git switch -c feature/cli-filter
```

Target behaviour:

```bash
node scripts/filter.js --category gear --max 60 --out data/cheap-gear.json
# → data/cheap-gear.json containing only gear items priced <= 60
```

### Task A — read and inspect (25 min)

1. `data/products.json` — reuse Day 13's products (at least 10, with `id, name, price, category`).
2. `scripts/filter.js` — read the file with `readFile(..., "utf8")` + `JSON.parse`, then
   `console.log("Loaded", products.length, "products")`.
3. Run it from the repo root **and** from inside `scripts/` — both must find the file. Fix the path with
   `import.meta.dirname` + `path.join` (§ 4).
4. Add a `--help` branch: if `process.argv` contains `--help`, print usage and exit `0`.

### Task B — filter and format (30 min)

1. Parse named args into an object — `--category gear --max 60` → `{ category: "gear", max: 60 }`.
   Start from `process.argv.slice(2)` and walk pairs; no library needed.
2. Apply the filters with the Day 8 shapes: `.filter` for `category`, `.filter` for `price <= max`.
   Missing flag = no restriction (filter is optional, not `undefined`).
3. Sort by price ascending **on a copy** (Day 13's trap), and log a small table: name, price, category.
4. Print a summary to **stdout** — `12 of 14 products matched` — and errors to **stderr**.

### Task C — write, validate, exit properly (35 min)

1. `--out` path → `mkdir(dirname, { recursive: true })` then `writeFile(..., JSON.stringify(result, null, 2))`.
   Default to `data/filtered.json` when omitted.
2. **Validate before writing:** file missing → clear stderr message + `process.exit(1)`; malformed JSON →
   catch the `SyntaxError` and say *which file* failed; `--max` not a number → reject it.
3. Print the output path and the record count on success; exit `0`. Check `echo $LASTEXITCODE` (PowerShell) /
   `echo $?` (bash) after a failure.
4. Stretch: add `--sort price|name` and `--desc`, plus an npm script — `npm run filter -- --category desk` —
   and confirm the extra `--` passes flags through.
5. Add a README with usage examples and an `.gitignore` containing `node_modules/`.

```bash
git add .
git commit -m "CLI reads and parses the products JSON"
git commit -m "Named-argument parsing and filters"
git commit -m "Write filtered output with validation and exit codes"
git push -u origin feature/cli-filter   # → PR → self-review → merge
```

---

## 8 · Cheat sheet

```bash
node file.js                 # run a script
node                         # REPL (.exit to leave)
node --version               # runtime version
npm init -y                  # package.json
npm install <pkg>            # dependency
npm install -D <pkg>         # devDependency
npm uninstall <pkg>
npm run <script>             # from package.json "scripts"
npm run filter -- --max 60   # "--" forwards flags to the script
npx <pkg>                    # run a package binary without installing globally
```

```js
// ESM entry (package.json has "type": "module")
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const here = import.meta.dirname;                    // script's folder
const args = process.argv.slice(2);                  // YOUR arguments

const products = JSON.parse(await readFile(path.join(here, "data/products.json"), "utf8"));

const result = products
  .filter((p) => !category || p.category === category)
  .filter((p) => max === undefined || p.price <= max)
  .sort((a, b) => a.price - b.price);                // already a new array here

await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify(result, null, 2), "utf8");

console.error("…");        // stderr
process.exit(1);           // failure — non-zero
```

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Cannot use import statement outside a module` | project is CJS | add `"type": "module"` to `package.json` |
| `require is not defined` | project is ESM | use `import`, or rename to `.cjs` |
| `ERR_MODULE_NOT_FOUND` on a local file | missing extension | `./helper.js`, not `./helper` |
| `__dirname is not defined` | ESM has no `__dirname` | `import.meta.dirname` |
| script can't find `data/products.json` | path relative to `cwd` | anchor with `import.meta.dirname` |
| `JSON.parse` throws at startup | malformed file | wrap in `try/catch`, name the file |
| output is `Buffer …` gibberish | `readFile` without encoding | pass `"utf8"` |
| array order changed after filtering | `.sort` mutated source | `[...rows].sort(...)` |
| `node_modules` in `git status` | no `.gitignore` | add `node_modules/` (and never commit it) |

---

## 9 · Quick self-check

1. Same language — what actually differs between the browser and Node?
2. Name three globals/APIs that exist in one runtime but not the other.
3. What does "non-blocking I/O" mean, and which thread does the waiting?
4. When is `readFileSync` acceptable, and when is it a bug?
5. `process.argv` — which indexes are the node binary and the script, and where do your flags start?
6. Why does a CLI need meaningful exit codes?
7. CommonJS vs ESM — the import/export syntax, and how Node decides which a `.js` file is.
8. Why does ESM require `./helper.js` but CommonJS accepts `./helper`?
9. You need the script's own folder in ESM — what replaces `__dirname`?
10. Why is `node_modules/` gitignored while `package-lock.json` is committed?
11. `^5.1.0` vs `~5.1.0` vs `5.1.0` — what does each allow?
12. Which `path` function do you use for joining pieces, and why never string-concatenate slashes?
13. Reading a text file without an encoding returns what, and why does `JSON.parse` fail on it?
14. `writeFile` to an existing path — overwrite, append, or error?

> Answers: (1) The runtime — the APIs around the language: DOM/fetch/localStorage vs fs/path/http/process. (2) Browser only: `document`, `window`, `localStorage`; Node only: `process`, `fs`, `path`, `os`. (3) The program hands the wait to the OS/libuv and keeps executing; callbacks are queued to the event loop and run when the data arrives — your one JS thread is never parked on the disk. (4) Startup, one-off scripts and tests; never in a server request path, where it blocks every other user. (5) `[0]` node binary, `[1]` script path; your arguments start at `slice(2)`. (6) Shells, npm scripts and CI branch on them — `0` success, non-zero failure; a script that always exits `0` can't fail a pipeline. (7) `require`/`module.exports` vs `import`/`export`; `package.json` `"type": "module"` (or `.mjs`/`.cjs`) decides, defaulting to CommonJS. (8) ESM resolves paths statically before execution and requires exact specifiers; CJS resolves at runtime and fills in extensions. (9) `import.meta.dirname` (Node 20.11+), or derive it from `import.meta.url` with `fileURLToPath`. (10) `node_modules` is huge and fully regenerable from the manifest; the lockfile pins exact versions so every machine installs the same tree. (11) `^` allows minor+patch within 5.x; `~` allows patch within 5.1.x; exact pins 5.1.0 only. (12) `path.join` — it inserts the correct separator per OS; hardcoded `/` or `\` breaks on the other platform. (13) A `Buffer` of raw bytes; `JSON.parse` expects a string and throws on the Buffer. (14) Overwrite (truncate) — use `appendFile` to add, and check existence first if clobbering matters.

**Tomorrow — Day 16:** Express.js basics. Today's script runs once and exits; tomorrow a Node process **stays
alive and listens** on a port. Same `fs`/`path`/`package.json` foundations, plus routes, middleware, and the
first `GET /products` that Day 14's React app could actually call.
