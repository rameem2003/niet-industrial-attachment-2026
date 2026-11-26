# Day 15 Extra — `node:http`: your first server

> Companion notes to `readme.md` (Day 15: Node.js Fundamentals) and `path.md`. `path.js` in this folder
> already reads `datas/data.json` and serves it on a port — these notes explain what those lines actually do,
> then grow the script into a small JSON API **without any framework**. That's the manual version of what
> Express (Day 16) automates.

---

## 1 · What a server is — a process that never exits

Every program so far ran, printed, and ended. A server is different: it **stays alive**, waiting for requests:

```text
node path.js
   │
   ├─ reads the file          (once, or per request)
   ├─ binds a port            ← the OS now routes traffic here
   └─ event loop waits…       ← no request = no work, but the process lives
        │
        ▼
   GET /api/users  ──►  your handler  ──►  response  ──►  connection stays open
```

| Term | Meaning here |
| --- | --- |
| **port** | a number that identifies the program on the machine — `3000`, `5173`, `443` |
| **localhost** / `127.0.0.1` | this machine, loopback only — nobody else can reach it |
| **request** | method + path + headers + optional body, sent by the client |
| **response** | status + headers + optional body, sent back exactly once |

HTTP is just **text over TCP**. The browser sends something like:

```http
GET /api/users?age=40 HTTP/1.1
Host: localhost:3000
Accept: application/json
```

and expects:

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Content-Length: 91

[{"name":"Rameem","age":40}]
```

Everything in this lecture is about producing that second block correctly. `node:http` gives you the raw
pipes; you write the status line, headers, and body yourself.

> **What changed in `path.js`.** Three fixes, and they're the first three lessons here:
> 1. `path.join(__dirname, "datas", "data.json")` instead of `path.resolve("datas", …)` — the old version
>    depended on the folder you *ran* from (`path.md` § 4).
> 2. `fs/promises` instead of a hand-wrapped callback — the old wrapper called `reject(err)` and then still
>    called `resolve(data)`; the first settle wins, but don't rely on that.
> 3. `res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" })` and a `try/catch` — without a
>    content type, clients guess (PowerShell showed the JSON as raw byte values); without the catch, a failed
>    read becomes an unhandled rejection — the request hangs and modern Node may exit the process.

---

## 2 · `createServer` — one function, called per request

```js
const http = require("node:http");

const server = http.createServer((req, res) => {
  res.end("Hello Rameem");
});

server.listen(3000, () => {
  console.log("http://localhost:3000");
});
```

```bash
node server.js        # Ctrl+C to stop
```

- **The callback runs once per request** — not once at startup. Ten visitors = ten calls.
- `req` is readable (incoming data), `res` is writable (outgoing answer).
- `res.end(...)` **sends** the response and finishes it. Forget it and the browser spins forever.
- `listen` is asynchronous: the callback fires when the port is bound. Requests can't arrive before that.

Prefer to keep the handler `async` (you'll `await` file reads):

```js
const server = http.createServer(async (req, res) => { … });
```

An async handler is fine — but a **rejected** promise inside it is an unhandled rejection, which crashes the
process by default. That's what the `try/catch` in `path.js` is for (§ 9).

---

## 3 · The request object — what the client actually sent

```js
http.createServer((req, res) => {
  console.log(req.method);   // "GET" | "POST" | "PUT" | "DELETE" …
  console.log(req.url);      // "/api/users?age=40"   ← path + query, NOT the host
  console.log(req.headers);  // { host, accept, "content-type": … }
});
```

`req.url` is **not** a full URL. There's no `http://localhost:3000` in it, so `new URL(req.url)` alone throws.
Give it a base:

```js
const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);

url.pathname;                  // "/api/users"
url.searchParams.get("age");   // "40" — always a string, or null
url.searchParams.get("page") ?? "1";
```

| Piece | Comes from | Notes |
| --- | --- | --- |
| `req.method` | request line | uppercase: `"GET"` |
| `req.url` | request line | path + query only |
| `req.headers` | headers | lowercase keys; `req.headers["content-type"]` |
| body | the stream `req` | **not parsed** — you read it yourself (§ 6) |
| `req.httpVersion`, `req.socket.remoteAddress` | connection | diagnostics |

Why parse at all? So `/api/users?age=40` and `/api/users?age=25` hit the same route with different filters —
the same query-string idea as Day 11's `useSearchParams`, on the server side.

---

## 4 · The response object — status, headers, body

`res.writeHead(status, headers)` writes the status line and headers; `res.end(body)` sends the body and closes:

```js
res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
res.end(JSON.stringify(users));
```

| Status | Means | Use for |
| --- | --- | --- |
| `200 OK` | here's the data | successful GET |
| `201 Created` | it was created | successful POST |
| `204 No Content` | success, empty body | `OPTIONS`, DELETE |
| `400 Bad Request` | your input is wrong | invalid JSON, missing field |
| `404 Not Found` | no such route/resource | unknown path, missing record |
| `405 Method Not Allowed` | path exists, method doesn't | `DELETE /api/users` |
| `500 Internal Server Error` | **we** broke | failed file read, bug |

Rules that prevent 90% of server bugs:

1. **Exactly one response per request.** A second `res.end` throws `ERR_STREAM_WRITE_AFTER_END`; no `end` at
   all leaves the client hanging. Every branch (including errors) must end.
2. **Set `Content-Type`.** Without it clients sniff, and a JSON body may arrive as an opaque blob. `charset=utf-8`
   matters as soon as a name isn't ASCII.
3. **`res.end` accepts a string, Buffer, or nothing.** Objects must be `JSON.stringify`-ed first.
4. **Status before body.** `res.writeHead` must come before `res.end`; after `end`, headers are gone.
5. **Don't leak internals.** Send `{ "error": "Could not read data" }`, log the real stack to the server console.

Handy helper — write it once, use it in every branch:

```js
function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}
```

`res.write(chunk)` exists for streaming (logs, big downloads); for a JSON API, `res.end(JSON.stringify(…))`
is all you need.

---

## 5 · Routing by hand — method + pathname

A router is a chain of comparisons. Start with the data helper from `path.js`, then branch:

```js
const path = require("node:path");
const http = require("node:http");
const fs = require("node:fs/promises");

const PORT = process.env.PORT ?? 3000;
const DATA_FILE = path.join(__dirname, "datas", "data.json");

async function readUsers() {
  const text = await fs.readFile(DATA_FILE, "utf-8"); // text
  return JSON.parse(text);                            // → [{ name, age }, …]
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  const { pathname } = url;

  try {
    // GET /api/users            → the whole list
    if (req.method === "GET" && pathname === "/api/users") {
      return sendJson(res, 200, await readUsers());
    }

    // GET /api/users/0          → one record (index, because this file has no ids)
    if (req.method === "GET" && pathname.startsWith("/api/users/")) {
      const index = Number(pathname.split("/").at(-1));
      const users = await readUsers();
      const user = users[index]; // a real API would use find((u) => u.id === id)

      if (!user) return sendJson(res, 404, { error: "User not found" });
      return sendJson(res, 200, user);
    }

    // GET /api/users?age=40     → filtered list (query strings are optional filters)
    if (req.method === "GET" && pathname === "/api/older") {
      const min = Number(url.searchParams.get("age") ?? 0);
      const users = await readUsers();
      return sendJson(res, 200, users.filter((u) => u.age >= min));
    }

    // no route matched
    return sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    console.error(err); // full detail stays in the terminal
    return sendJson(res, 500, { error: "Internal server error" });
  }
});

server.listen(PORT, () => {
  console.log(`http://localhost:${PORT}/api/users`);
});
```

A few things worth noticing:

- Every branch **returns** — that's the "exactly one response" rule made mechanical.
- `Number(...)` on the path segment, same string trap as `useParams` on Day 11. `Number("abc")` is `NaN`,
  which matches nothing → 404. Good.
- `pathname.split("/").at(-1)` is fine for one segment; for nested routes, split and inspect, or reach for
  Express's `:id` params tomorrow.
- **Order matters only in that the first match returns.** Unlike Express, nothing stops after `sendJson` —
  returning is your job.
- `req.method` checks are how one path serves GET and POST differently.

The current `path.js` is the *zero-route* version: every URL returns the same JSON. That's a useful smoke test,
not an API — routing is the next step.

---

## 6 · Reading a request body — the part `http` doesn't do

A GET puts everything in the URL; a POST/PUT sends a **body stream**. `node:http` hands you the raw chunks:

```js
async function readBody(req, limit = 1_000_000) {
  const chunks = [];
  let size = 0;

  for await (const chunk of req) {
    size += chunk.length;                 // bytes, not characters
    if (size > limit) throw new Error("Body too large");
    chunks.push(chunk);
  }

  return Buffer.concat(chunks).toString("utf8");
}
```

Then parse it yourself — and treat malformed input as a client error, not a crash:

```js
if (req.method === "POST" && pathname === "/api/users") {
  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return sendJson(res, 400, { error: "Invalid JSON" });
  }

  if (typeof body.name !== "string" || !body.name.trim()) {
    return sendJson(res, 400, { error: "name is required" });
  }

  // demo only: nothing is saved yet
  return sendJson(res, 201, { name: body.name.trim(), age: Number(body.age) || 0 });
}
```

| Rule | Why |
| --- | --- |
| Read the **whole** stream before parsing | `JSON.parse` on half a body fails |
| Check the size | an unbounded body is a memory DoS |
| Wrap `JSON.parse` | user input is not trustworthy |
| Validate types/fields | `{ "age": "abc" }` must be rejected, not stored |
| Return `400`, not `500` | the client sent bad input; the server is fine |
| `201` + the created object | the client needs to know what was made |

This is exactly the work `express.json()` replaces on Day 16 — but now you know what it's doing.

---

## 7 · CORS — why your React app can't call this yet

Your Vite app runs at `http://localhost:5173`; this API at `http://localhost:3000`. Different **origin**
(scheme + host + port) = the browser blocks the response unless the API says it's allowed:

```js
res.setHeader("Access-Control-Allow-Origin", "http://localhost:5173");
res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
res.setHeader("Access-Control-Allow-Headers", "Content-Type");
```

And answer the **preflight** — the browser sends `OPTIONS` before a JSON POST to ask permission:

```js
if (req.method === "OPTIONS") {
  res.writeHead(204);   // headers already set above
  return res.end();     // no body
}
```

| Symptom in the browser console | Cause |
| --- | --- |
| `blocked by CORS policy` on GET | missing `Access-Control-Allow-Origin` |
| GET works, POST fails on preflight | `OPTIONS` not answered / methods not listed |
| `Request header field content-type is not allowed` | missing `Access-Control-Allow-Headers` |
| CORS error but `curl` works | CORS is a **browser** rule — the server is fine |

Two dev alternatives: Vite's `server.proxy` (same-origin from the browser's point of view), or just use
same-origin deployment later. For now: header on every response, plus the `OPTIONS` branch.

CORS is also the first thing you'll delete in production if frontend and API share a domain. It is not
authentication — anyone can call the API with `curl`.

---

## 8 · Ports and process lifecycle

```js
const PORT = process.env.PORT ?? 3000;
server.listen(PORT, () => console.log(`http://localhost:${PORT}`));
```

| Port | Usually |
| --- | --- |
| `80` / `443` | HTTP/HTTPS in production — behind a proxy, not your process |
| `3000` | this course's API convention |
| `5173` | Vite dev server (Day 7+) |
| `4173` | `vite preview` (Day 14) |
| `1024+` | safe for user processes; below that needs admin/root |

Common failures:

- **`EADDRINUSE`** — something already listens on that port. Find it (`netstat -ano | findstr :3000` on
  Windows, `lsof -i :3000` elsewhere) and stop it, or choose another `PORT`. That's why `path.js` now reads
  `process.env.PORT` — you can run a second copy without killing the first.
- **The process dies on Ctrl+C** — expected; a real deployment uses a process manager (PM2, systemd, the
  platform's runtime) to restart it.
- **Changes need a restart** — unlike Vite HMR, Node does not watch files. Use `node --watch server.js`
  (Node 18.11+) or `nodemon` while developing.
- **`localhost` is local-only** — `http://localhost:3000` works on your machine, but a phone on the same Wi-Fi
  needs your LAN IP, the OS firewall open, and (in Docker) an explicit `0.0.0.0` bind. This is why "works on
  my machine" and "deployed" are different problems.

---

## 9 · Errors — the server must always answer

An uncaught throw inside the handler means **no response**, and in modern Node an unhandled rejection also
**kills the process** by default:

```js
const server = http.createServer(async (req, res) => {
  try {
    // the real work
  } catch (err) {
    console.error("Request failed:", err);          // full detail → terminal
    if (!res.headersSent) {
      sendJson(res, 500, { error: "Internal server error" }); // safe detail → client
    } else {
      res.end();                                    // headers already went out
    }
  }
});
```

- **Log the error, don't send it.** Stack traces and file paths are reconnaissance for an attacker.
- **`res.headersSent`** guards the case where the failure happened mid-response.
- **Startup errors are different** — a missing data file at boot should crash loudly:

```js
readUsers().catch((err) => {
  console.error("Cannot start: data file unreadable", err);
  process.exit(1);
});
```

A server that starts "successfully" with no data is worse than one that refuses to start.

---

## 10 · Try it (20–30 minutes)

Extend `path.js` into the routed version from § 5, in place:

1. Add `sendJson` and the URL parse. Confirm `GET /api/users` returns the array and
   `GET /api/users/9` returns `404`.
2. Add `GET /api/older?age=30` — the query string is the filter (`searchParams`), not a new path.
3. Send a JSON POST with the body reader from § 6: valid `{ "name": "Nischal", "age": 22 }` → `201`;
   broken JSON → `400`; missing `name` → `400`.
4. Add the CORS headers + `OPTIONS` branch, then fetch from the browser console on any page:
   `await (await fetch("http://localhost:3000/api/users")).json()`.
5. Break it on purpose: rename `datas/data.json`, restart, and confirm a clean `500` instead of a crash.
   Rename it back.

```bash
# PowerShell
Invoke-RestMethod http://localhost:3000/api/users
Invoke-WebRequest http://localhost:3000/api/users/9 -SkipHttpErrorCheck | Select StatusCode

# curl (Git Bash / macOS / Linux)
curl -i http://localhost:3000/api/users
curl -i -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" -d '{"name":"Nischal","age":22}'
```

Commit as `feature/http-server` when the routes behave — same PR habit as Day 14.

---

## 11 · Cheat sheet

```js
const http = require("node:http");
const path = require("node:path");
const fs = require("node:fs/promises");

const PORT = process.env.PORT ?? 3000;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);

  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "http://localhost:5173");

  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }

  res.writeHead(200);
  res.end(JSON.stringify({ path: url.pathname }));
});

server.listen(PORT, () => console.log(`http://localhost:${PORT}`));
```

| Need | Code |
| --- | --- |
| method | `req.method` |
| path | `new URL(req.url, base).pathname` |
| query | `url.searchParams.get("age")` |
| status + headers | `res.writeHead(404, { "Content-Type": … })` |
| JSON body out | `res.end(JSON.stringify(obj))` |
| body in | `for await (const chunk of req)` → `Buffer.concat` → `JSON.parse` |
| end once | every branch `return res.end(...)` |
| error | `try/catch` → log server-side, `500` + safe message |

| Symptom | Cause | Fix |
| --- | --- | --- |
| browser spins forever | no `res.end` on some branch | end every path |
| `ERR_STREAM_WRITE_AFTER_END` | two responses | `return` after sending |
| JSON arrives as gibberish/bytes | no `Content-Type` | set `application/json; charset=utf-8` |
| `new URL(req.url)` throws | relative URL | pass a base: `"http://localhost"` |
| `EADDRINUSE` | port taken | stop the other process or change `PORT` |
| POST body is `undefined` | body not read (or no `express.json`) | read the stream (§ 6) |
| CORS error only in the browser | missing headers / preflight | `Access-Control-*` + `OPTIONS` |
| process exits on a bad request | unhandled async throw | `try/catch` around the handler |

---

## 12 · Quick self-check

1. What runs once at startup, and what runs once per request?
2. `req.url` for `GET /api/users?age=40` — what exactly is in it, and what's missing?
3. Why does `new URL(req.url)` fail, and what do you pass instead?
4. Which object reads incoming data, and which one writes the answer?
5. Why must `Content-Type` be set, and what can go wrong without it?
6. What happens if a handler never calls `res.end`? If it calls it twice?
7. Which status for: created, bad JSON, unknown route, our file read failed?
8. How do you tell "route doesn't exist" (404) from "method not allowed" (405)?
9. Why isn't `JSON.parse(req.body)` enough in plain `http`?
10. Why is a body size limit necessary?
11. Your fetch from `localhost:5173` to `localhost:3000` is blocked — what's the mechanism, and the two fixes?
12. Why log the full error but send only a generic message?
13. `listen(3000)` fails with `EADDRINUSE` — what does it mean, and two ways out?
14. Which Express features will replace `if (method && pathname)` routing and `readBody`?

> Answers: (1) `listen`'s callback fires once when the port is bound; the `createServer` callback fires for every request. (2) The path and query string — `/api/users?age=40`; the scheme, host, and port are not included. (3) `req.url` is relative, and `URL` needs a base — `new URL(req.url, "http://localhost")`. (4) `req` is the readable stream; `res` is the writable response. (5) Clients need to know how to interpret the bytes; without it they sniff or treat the body as opaque (PowerShell showed raw byte values), and JSON parsing may fail. (6) The client waits until timeout; a second end throws `ERR_STREAM_WRITE_AFTER_END`. (7) `201`, `400`, `404`, `500`. (8) Match the pathname first: no route → 404; route exists but `req.method` isn't handled → 405 with an `Allow` header. (9) Because `req` is a stream of chunks — there is no `req.body`; you must collect and decode it before parsing. (10) Without one, a malicious or buggy client can stream unlimited data into memory. (11) CORS — different origin; fix by setting `Access-Control-Allow-Origin` (+ methods/headers and an `OPTIONS` handler) or by using a Vite dev proxy/same origin. (12) The stack trace exposes paths and internals to attackers; the terminal log is for you, the client message is for them. (13) Another process already owns the port — stop it or run with a different `PORT` env var. (14) `app.get/post/...` for routing, `req.params`/`req.query` for URL data, `express.json()` for the body, `res.status().json()` for responses, and the `cors` package for headers.

**Tomorrow — Day 16 (Express).** Same server, less boilerplate:

| Here (`node:http`) | Express |
| --- | --- |
| `if (req.method === "GET" && pathname === "/api/users")` | `app.get("/api/users", handler)` |
| split the pathname yourself | `app.get("/api/users/:id")` → `req.params.id` |
| `new URL(...).searchParams` | `req.query.age` |
| `readBody` + `JSON.parse` | `express.json()` → `req.body` |
| `res.writeHead(...)` + `res.end(JSON.stringify(...))` | `res.status(200).json(...)` |
| manual CORS headers | `cors()` middleware |
| `try/catch` in every handler | one error-handling middleware |

Nothing disappears — Express wraps exactly what you wrote today.
