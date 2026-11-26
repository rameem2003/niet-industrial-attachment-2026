# Day 15 Extra — The `path` module: one codebase, three path grammars

> A companion mini-lecture to `readme.md` (Day 15: Node.js Fundamentals), focused on **one** question:
> why does every Node file-reading example say `path.join(...)` instead of just writing a string?
>
> Short answer: **a path is not a string — it's a string with an OS-specific grammar.** The same repo runs on
> your Windows laptop, a teammate's Mac, and a Linux CI runner. Those three disagree about separators, roots,
> and case. The `path` module is the translator.

---

## 1 · The one problem — `/` is not universal

The same project folder, as each OS wants to write it:

```text
Windows     C:\Users\You\projects\product-cli\data\products.json
macOS       /Users/You/projects/product-cli/data/products.json
Linux       /home/you/projects/product-cli/data/products.json   ← CI, Docker, most servers
```

| | Windows (`win32`) | macOS / Linux (`posix`) |
| --- | --- | --- |
| Separator | `\` (backslash) | `/` (slash) |
| Path list separator (`PATH` env) | `;` | `:` |
| Root | `C:\`, `D:\`, or `\\server\share` (UNC) | `/` |
| Case sensitivity | insensitive (`Data` = `data`) | sensitive (`Data` ≠ `data`) |

So this line is a bug waiting for a different machine:

```js
// ❌ written on Windows
const file = "data\\products.json";

// on Linux/macOS that is ONE filename whose name contains a backslash:
//   data\products.json  →  no such file
```

And the reverse trap is subtler:

```js
// ⚠️ Node's fs happens to accept "/" on Windows too…
const file = "data/products.json";

// …but Windows' real separator is still "\". So this string breaks the moment it
// leaves Node: compared against a path from a config file, passed to a CLI tool,
// printed into a log another tool parses, or used in a shell command.
```

The fix isn't "remember to use the right slash." It's **never assemble paths from strings at all**:

```js
import path from "node:path";

const file = path.join("data", "products.json");
// Windows → data\products.json
// Linux   → data/products.json
```

That's the whole point of the module. Everything below is consequences of it.

> **Why this matters more after today.** Day 13–14 ran only on your machine. From Day 16 on, the same code runs
> in a terminal you don't control — a Linux CI job, a Docker container, a Vercel build. Path bugs don't show up
> locally; they show up *there*, at 2 a.m., as `ENOENT`.

---

## 2 · `path.join` — the default for building paths

`join` takes pieces, adds the platform separator **between** them, and normalises the result:

```js
import path from "node:path";

path.join("data", "products.json");          // "data/products.json"      (POSIX)
path.join("data", "2026", "nov", "a.json");  // "data/2026/nov/a.json"
path.join("data", "..", "config.json");      // "config.json"  ← ".." resolved
path.join("data/", "/products.json");        // "data/products.json" ← no doubled slash
```

What it handles so you don't:

- **separator** — `\` on Windows, `/` elsewhere, chosen at runtime;
- **duplicates** — `"data/" + "/x"` becomes `data/x`, not `data//x`;
- **noise** — `.` segments dropped, `..` collapsed, trailing slashes tidied.

What it does **not** do:

| `join` does not… | Because |
| --- | --- |
| touch the filesystem | `path` is pure string logic — it never checks existence |
| make the result absolute | `join("data", "x")` is still relative (§ 3) |
| resolve symlinks | that's `fs.realpath` |
| know about URLs | `join` is for filesystem paths, not `https://…` |

Two habits:

```js
// ✅ pieces, never pre-joined strings
path.join("data", category, `${id}.json`);

// ❌ don't "help" it
path.join("data/" + category + "/" + id + ".json");
```

`path.join` throws a `TypeError` if any piece isn't a string — which is a feature: a `undefined` from a missing
config fails loudly at the path, not silently as `data/undefined/x.json`.

---

## 3 · `path.resolve` — the answer must be absolute

`join` glues pieces. `resolve` glues pieces **and keeps going until the path is absolute**, using the current
working directory (`process.cwd()`) as the base:

```js
// run from C:\Users\You\projects\product-cli   (or /home/you/product-cli)

path.join("data", "products.json");
// → "data/products.json"                        relative — depends on cwd later

path.resolve("data", "products.json");
// → "C:\Users\You\projects\product-cli\data\products.json"   (or /home/you/…)
```

| | `path.join(...)` | `path.resolve(...)` |
| --- | --- | --- |
| Output | relative if inputs are relative | **always absolute** |
| Base | none | `process.cwd()` |
| Absolute input | glued in (`join("a", "/b")` → `a/b`) | **resets** the result (`resolve("a", "/b")` → `/b`) |
| Use for | paths relative to a known folder | paths that must be unambiguous *right now* |

Both normalise. Neither checks the disk.

```js
path.resolve("data");        // cwd/data
path.resolve("/data", "x");  // /data/x       ← absolute segment resets
path.resolve();              // cwd itself
```

**When to use which:** if you already anchored to a folder (the script's own directory, a project root,
`process.cwd()` captured once), `join` is enough and clearer. Use `resolve` when you're starting from a bare
relative string and need an absolute answer — logging, comparisons, cache keys, or passing the path to a child
process that may run elsewhere.

---

## 4 · The cwd trap — "works on my machine" because you stood in the right folder

This is the path bug you will actually write this week:

```text
product-cli/
  data/products.json
  scripts/filter.js        ← readFile("data/products.json")
```

```bash
node scripts/filter.js       # ✅ finds data/products.json
cd scripts && node filter.js # ❌ ENOENT: scripts/data/products.json
```

`"data/products.json"` is resolved against **`process.cwd()`** — the folder you *ran the command from* — not
against the file that contains the code. Every runner (npm scripts, CI, cron, an IDE's play button) chooses a
different cwd, so a cwd-relative path is a coin flip.

Anchor the path to the **script**, once, at the top of the file:

```js
// ESM (package.json has "type": "module")
import path from "node:path";

const here = import.meta.dirname;            // this file's folder — Node 20.11+
const DATA = path.join(here, "..", "data", "products.json");
```

```js
// CommonJS equivalent
const path = require("node:path");
const DATA = path.join(__dirname, "..", "data", "products.json");
```

Now both commands above read the same file. (`import.meta.dirname` is newer; the older portable form is
`path.dirname(fileURLToPath(import.meta.url))` — same idea, one import more.)

> **`import.meta.url` is a URL, not a path.** `path.join(import.meta.url, "data")` produces nonsense like
> `file:\C:\…\data`. Convert first with `fileURLToPath` — or use `import.meta.dirname` directly.

| Base | Expression | Stable across cwd? |
| --- | --- | --- |
| where you ran the command | `process.cwd()` | ✅ but changes per invocation |
| this file's folder | `import.meta.dirname` / `__dirname` | ✅ fixed in the repo |
| project root | `path.join(here, "..")` | ✅ if the tree doesn't move |
| the user's home | `os.homedir()` | ✅ per machine |

---

## 5 · The rest of the vocabulary — inspect, don't split

Once paths are built with `join`, **never** take them apart by splitting on a slash. Use the accessors:

```js
import path from "node:path";

const file = path.join("data", "archive.tar.gz");

path.dirname(file);    // "data"              the folder
path.basename(file);   // "archive.tar.gz"    the file name
path.extname(file);    // ".gz"               last dot only
path.basename(file, path.extname(file)); // "archive.tar"   name without extension
```

```js
path.parse("/home/you/data/products.json");
// {
//   root: "/", dir: "/home/you/data", base: "products.json",
//   ext: ".json", name: "products"
// }

path.format({ dir: "/home/you/data", name: "report", ext: ".md" });
// "/home/you/data/report.md"     ← parse's inverse
```

| Function | Answers | Example (`/a/b/c.json`) |
| --- | --- | --- |
| `dirname(p)` | which folder? | `/a/b` |
| `basename(p)` | which name? | `c.json` |
| `basename(p, ".json")` | name without that suffix | `c` |
| `extname(p)` | which extension? | `.json` |
| `parse(p)` | all of the above at once | `{ root, dir, base, ext, name }` |
| `relative(from, to)` | how do I get from A to B? | `path.relative("/a", "/a/b/c.json")` → `b/c.json` |
| `isAbsolute(p)` | is it rooted? | `true` for `/a`; on Windows, `C:\a` |
| `normalize(p)` | cleaned-up form | `a//b/../c` → `a/c` |
| `sep` | this OS's separator | `/` or `\` |
| `delimiter` | this OS's **list** separator | `:` or `;` |

Two separators, easily confused:

```js
path.sep;        // one path:   "data" + path.sep + "products.json"
path.delimiter;  // a LIST:     process.env.PATH.split(path.delimiter)
                 //             C:\bin;C:\Windows\...  vs  /usr/bin:/bin
```

Splitting a Windows `PATH` on `:` shreds drive letters (`C:\…`). That's the whole reason `delimiter` exists.

`extname` edge cases worth knowing: `".gitignore"` → `""` (a dotfile has no extension), `"file."` → `"."`,
`"archive.tar.gz"` → `".gz"`.

**Testing both worlds on one machine:** `path` also exposes the other implementation explicitly, which makes
cross-platform behaviour reproducible in a unit test:

```js
path.win32.join("data", "products.json");  // "data\\products.json"   — even on Linux
path.posix.join("data", "products.json");  // "data/products.json"    — even on Windows
```

Use these in tests to assert both shapes; use plain `path` in application code.

---

## 6 · The security half — a path from a user is an attack, not a path

The moment a path contains user input (`?file=report.pdf`), it can contain `..`:

```js
// ❌ the classic path traversal
const file = path.join("uploads", req.query.file);
// request: file = "../../../etc/passwd"
// → uploads/../../../etc/passwd → /etc/passwd
```

`join` normalises `..` — it does **not** forbid it. And on Windows the input can be `..\..\windows\win.ini`
or even an absolute `C:\secrets.txt` (which `join` would append, but `resolve` would jump to). The rule:

> **Resolve the final target, then prove it is still inside the allowed folder.**

```js
import path from "node:path";

const BASE = path.resolve("uploads");          // absolute, fixed
const target = path.resolve(BASE, userInput);  // absolute, normalised

const rel = path.relative(BASE, target);
const inside = rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);

if (!inside) {
  throw new Error("Invalid file path");        // reject, don't "sanitise"
}
```

Why not `target.startsWith(BASE)`? Because `/data/uploads-private` also starts with `/data/uploads`. The
`path.relative` check asks "is the route from BASE to target strictly downward?" — the precise question.

Two more notes for Day 16+:

- If the filename is flat (no user-chosen subfolders), the strongest fix is `path.basename(userInput)` — it
  strips every directory component, so `../../etc/passwd` becomes `passwd`.
- Symlinks can escape a folder while the string looks contained; if that threat matters, compare
  `fs.realpath` results. Today: know the string-level check.

Also: case. Windows and macOS (by default) treat `Data` and `data` as the same folder; Linux does not. Code that relies on
case-insensitive matching of paths works at home and breaks in CI — one more reason not to hand-compare
path strings.

---

## 7 · Try it (10 minutes)

No new project — just prove the difference in the runtime you already have:

```js
// path-demo.js
import path from "node:path";

const pieces = ["data", "products.json"];

console.log("win32 :", path.win32.join(...pieces));
console.log("posix :", path.posix.join(...pieces));
console.log("here  :", path.join(...pieces));
console.log("cwd   :", process.cwd());
console.log("script:", import.meta.dirname);
console.log("abs   :", path.resolve(...pieces));
console.log("parse :", path.parse(path.resolve(...pieces)));
```

```bash
node path-demo.js
cd .. && node class15/path-demo.js     # same script, different cwd — watch "abs" change
```

Then delete the demo. The two lines worth remembering are the `win32`/`posix` pair — that's the cross-platform
problem and its solution, visible on one machine.

---

## 8 · Cheat sheet

```js
import path from "node:path";

// build
path.join("data", "products.json");            // "data/products.json" | "data\products.json"
path.resolve("data", "products.json");         // absolute, based on cwd
path.join(import.meta.dirname, "..", "data"); // anchor to the SCRIPT, not the cwd

// inspect
path.dirname(p);                               // folder
path.basename(p);                              // name with extension
path.basename(p, path.extname(p));             // name without extension
path.extname(p);                               // ".json" (last dot)
path.parse(p);                                 // { root, dir, base, ext, name }
path.relative(from, to);                       // how to get from A to B
path.isAbsolute(p);                            // rooted or not
path.normalize(p);                             // clean up ., .., //
path.sep;                                      // "\" | "/"    one path
path.delimiter;                                // ";" | ":"    a PATH list

// prove cross-platform behaviour in tests
path.win32.join(...);  path.posix.join(...);

// never
"data\\" + file;  "data/" + file;  p.split("/");  p.split("\\");
```

| Symptom | Cause | Fix |
| --- | --- | --- |
| `ENOENT` only in CI / Docker | hardcoded `\`, or cwd-relative path | `path.join` + anchor to `import.meta.dirname` |
| `ENOENT` only when run from another folder | path relative to `cwd` | anchor to the script's folder |
| `data\\undefined\\x.json` | a missing config value | validate before joining (join throws on non-strings) |
| `file:\C:\…` in an error | `join` given a `file://` URL | `fileURLToPath(import.meta.url)` first |
| path check passes but file is outside | `startsWith` prefix bug | `path.relative` containment check |
| Windows `PATH` parsed wrongly | split on `:` | split on `path.delimiter` |
| file not found only on Linux | filename case mismatch | match the real case exactly |

---

## 9 · Quick self-check

1. In one sentence: why is a path not just a string?
2. Which three things differ between Windows and POSIX paths?
3. `"data\\products.json"` on Linux — what is that string, physically?
4. Node's `fs` accepts `/` on Windows — so why still avoid hand-built forward-slash paths?
5. What does `path.join` add between pieces, and what does it do with `..`?
6. Name three things `path.join` does **not** do.
7. `join` vs `resolve` — which one consults `process.cwd()`, and which can return a relative path?
8. `path.resolve("a", "/b")` → ? And `path.join("a", "/b")` → ?
9. Why does `node scripts/filter.js` work while `cd scripts && node filter.js` fails with a relative path?
10. What replaces `__dirname` in ESM, and why isn't `import.meta.url` a drop-in?
11. `path.sep` vs `path.delimiter` — give one use for each.
12. `path.extname("archive.tar.gz")` and `path.extname(".gitignore")` — and why?
13. Why is `target.startsWith(BASE)` an unsafe containment check, and what replaces it?
14. How do you test Windows path behaviour on a Linux CI runner?

> Answers: (1) It's a string whose meaning (separator, root, case rules) is defined by the OS — the same characters mean different things on different platforms. (2) Separator (`\` vs `/`), path-list separator (`;` vs `:`), and root/case rules (drive letters/UNC + case-insensitive vs `/` + case-sensitive). (3) One filename containing a literal backslash — no folder is involved, so the file isn't found. (4) `/` is not Windows' canonical separator; the string breaks when compared, logged, parsed by another tool, or used in a shell command — only Node's fs is forgiving. (5) The platform separator; it normalises `.` and collapses `..` segments. (6) It doesn't touch the filesystem, doesn't make paths absolute, doesn't resolve symlinks (nor understand URLs). (7) `resolve` uses `cwd` and always returns absolute; `join` never consults `cwd` and returns relative if its inputs are relative. (8) `resolve` → `/b` (absolute segment resets); `join` → `a/b`. (9) The relative path is resolved against the *current working directory* — the folder you ran from — not the script's folder. (10) `import.meta.dirname` (Node 20.11+); `import.meta.url` is a `file://` URL, so it must go through `fileURLToPath` before path functions. (11) `sep` joins path segments (`data + sep + file`); `delimiter` splits a list of paths (`process.env.PATH.split(path.delimiter)`). (12) `.gz` and `""` — `extname` takes only the last dot, and a leading dot marks a dotfile, not an extension. (13) A sibling like `/data/uploads-private` shares the prefix `/data/uploads`; `path.relative(BASE, target)` checks the actual route (empty or `..`-free and not absolute) instead of string prefixes. (14) Call `path.win32.*` and `path.posix.*` explicitly in tests — both implementations ship on every platform.

**Back to the main lecture:** `readme.md` § 6–7 — `fs` reads the file, `path` builds its name, `process.argv`
says what to filter. Today's CLI is those three working together.
