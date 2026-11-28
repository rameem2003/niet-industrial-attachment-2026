# Day 15 Extra — APIs, HTTP methods & a real JSON file

> Companion to `readme.md`, `path.md`, and `server.md`. One `createServer` callback: read the file, check the
> path + method, write the file back. No framework, no router, no validation helpers.
>
> Runnable demo: [`api.js`](./api.js) + [`datas/users.json`](./datas/users.json)

---

## 1 · Why an API at all?

An **API** is the contract between two programs: *"send these requests, get these answers."*

```text
React app  ─┐
mobile app ─┼──►  GET  /api/users   ──►  Node server  ──►  users.json
curl/tests ─┘     POST /api/users
```

| Without an API | With an API |
| --- | --- |
| every client needs file access + parsing code | one server owns the data; clients speak HTTP |
| rules are copied into each client | rules live in one place |
| browser-only | any client: React, mobile, `curl`, tests |
| changing storage breaks every app | storage changes stay behind the contract |

The contract is the product: URLs, methods, bodies, status codes. As long as those stay the same, you can
rewrite everything behind them.

---

## 2 · The five methods

| Method | Means | Body? | CRUD | Success |
| --- | --- | --- | --- | --- |
| `GET` | read (safe — never changes data) | no | Read | `200` |
| `POST` | create a new record | ✅ | Create | `201` |
| `PUT` | **replace** the whole record | ✅ | Update | `200` |
| `PATCH` | change **some** fields | ✅ | Update | `200` |
| `DELETE` | remove the record | no | Delete | `204` |

Two more words:

- **Safe** — `GET` doesn't change anything, so it can be cached, prefetched, refreshed 100 times.
- **Idempotent** — sending it twice leaves the same result. `PUT`/`DELETE` are; `POST` isn't (two sends =
  two records — that's why double-click orders happen).

### CRUD ↔ route map

| Action | Method + URL | Body |
| --- | --- | --- |
| list all | `GET /api/users` | — |
| read one | `GET /api/users/1` | — |
| create | `POST /api/users` | `{ "name": "Nischal", "age": 22 }` |
| replace one | `PUT /api/users/1` | `{ "name": "Nischal R.", "age": 23 }` |
| change one field | `PATCH /api/users/1` | `{ "age": 30 }` |
| remove one | `DELETE /api/users/1` | — |

---

## 3 · Design the URL first

The URL names the **thing**; the method names the **action**.

| ❌ Verb in the URL | ✅ Resource + method |
| --- | --- |
| `GET /api/getUsers` | `GET /api/users` |
| `POST /api/createUser` | `POST /api/users` |
| `POST /api/deleteUser/3` | `DELETE /api/users/3` |
| `GET /api/users/3/updateAge` | `PATCH /api/users/3` |

Three rules that keep it clean:

- **Filters are query strings:** `/api/users?minAge=30` — not a new path.
- **The server owns the id.** The client sends `name` and `age`; the server computes the next id.
- **One error shape:** `{ "error": "User not found" }` — the client can always read `data.error`.

---

## 4 · One method at a time

### 4.1 `GET` — read, never change

**Why.** GET is the only safe method. It promises not to touch data, which is why browsers cache it and
crawlers are allowed to walk it.

**How.**

1. `req.method === "GET"` and the path is `/api/users` → return the whole array.
2. Path starts with `/api/users/` → `find` by id; found → the user, missing → `404`.
3. No `saveUsers` call — the file is only read.

```http
GET /api/users/2

200 OK
{ "id": 2, "name": "Siam", "age": 25 }
```

A filter with no matches is **not** an error: `?minAge=200` → `200 []`. An unknown id **is**: `404`.

### 4.2 `POST` — create a new record

**Why.** "Add a new member to this collection." The client doesn't choose the URL or the id — the server
does, and returns it. Not idempotent: retrying creates a second record.

**How.**

1. `readBody(req)` → `JSON.parse` the body.
2. `const nextId = Math.max(0, ...users.map((u) => u.id)) + 1;` — biggest existing id + 1, read from the file.
3. `users.push(user)` → `await saveUsers(users)` → answer `201` with the new object.

```http
POST /api/users
Content-Type: application/json

{ "name": "Nischal", "age": 22 }

201 Created
{ "id": 3, "name": "Nischal", "age": 22 }
```

**Why not a `let nextId = 3` outside the server?** It resets on restart and collides with ids already in the
file. The file is the truth, so compute from the file.

### 4.3 `PUT` — replace the whole record

**Why.** "Here is the complete new version." The client sends the whole object, so the result is predictable.
Idempotent: the same PUT twice leaves the same file.

**How.**

1. `findIndex` by id; `-1` → `404`.
2. Read the body.
3. Replace the element: `users[index] = { id, name, age }` — the id comes from the **URL**, not the body.
4. `saveUsers` → `200` with the new object.

```http
PUT /api/users/3
Content-Type: application/json

{ "name": "Nischal R.", "age": 23 }

200 OK
{ "id": 3, "name": "Nischal R.", "age": 23 }
```

### 4.4 `PATCH` — change only what was sent

**Why.** Small edits without resending the whole object: rename a user, change an age, toggle a flag.

**How.**

1. `find` the user; missing → `404`.
2. Read the body.
3. Copy **only the fields that arrived**:
   ```js
   if (body.name !== undefined) user.name = body.name;
   if (body.age !== undefined) user.age = body.age;
   ```
4. `saveUsers` → `200`.

```http
PATCH /api/users/3
Content-Type: application/json

{ "age": 30 }

200 OK
{ "id": 3, "name": "Nischal R.", "age": 30 }   ← name survived
```

### PUT vs PATCH — same record `{ "id": 3, "name": "Nischal", "age": 22 }`

| Body | `PUT /api/users/3` | `PATCH /api/users/3` |
| --- | --- | --- |
| `{ "name": "Nischal R." }` | `200`, age becomes **missing** | `200`, name changes, age stays 22 |
| `{ "age": 30 }` | `200`, name becomes **missing** | `200`, age changes, name stays |
| `{ "name": "N. R.", "age": 30 }` | `200`, full replace | `200`, both change |

That first column is the honest cost of no validation: PUT with a half body **deletes** the missing field.
§ 5 shows the one fix.

### 4.5 `DELETE` — remove the record

**Why.** "This resource should no longer exist." `DELETE` twice leaves the same state (gone); the second
answer is just `404`.

**How.**

1. `findIndex` by id; `-1` → `404`.
2. `users.splice(index, 1)`.
3. `await saveUsers(users)`.
4. `204 No Content` + `res.end()` — done, no body.

```http
DELETE /api/users/3

204 No Content
(no body)
```

Real systems often **soft delete** (`{ "deletedAt": "..." }`) so history and undo stay possible. Same
methods, same status codes.

---

## 5 · The whole server

Save as `api.js`, run `node api.js`. Read it top to bottom — there is no other file to look at.

```js
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

const PORT = process.env.PORT ?? 3000;
const FILE = path.join(__dirname, "datas", "users.json");

// read the file → array
const readUsers = async () => JSON.parse(await fs.readFile(FILE, "utf8"));

// write the array → file; temp + rename means the file is never half-written
async function saveUsers(users) {
  await fs.writeFile(FILE + ".tmp", JSON.stringify(users, null, 2));
  await fs.rename(FILE + ".tmp", FILE);
}

// collect the request body, then turn it into an object
async function readBody(req) {
  let body = "";
  for await (const chunk of req) body += chunk;
  return JSON.parse(body);
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");

  try {
    const users = await readUsers();
    const url = new URL(req.url, "http://localhost");
    const id = Number(url.pathname.split("/").pop()); // "/api/users/3" → 3

    // GET /api/users → all users
    if (req.method === "GET" && url.pathname === "/api/users") {
      return res.end(JSON.stringify(users));
    }

    // GET /api/users/3 → one user
    if (req.method === "GET" && url.pathname.startsWith("/api/users/")) {
      const user = users.find((u) => u.id === id);
      if (!user) { res.statusCode = 404; return res.end(JSON.stringify({ error: "User not found" })); }
      return res.end(JSON.stringify(user));
    }

    // POST /api/users → create; the server picks the id
    if (req.method === "POST" && url.pathname === "/api/users") {
      const body = await readBody(req);
      const nextId = Math.max(0, ...users.map((u) => u.id)) + 1;
      const user = { id: nextId, name: body.name, age: body.age };
      users.push(user);
      await saveUsers(users);
      res.statusCode = 201;
      return res.end(JSON.stringify(user));
    }

    // PUT /api/users/3 → replace the whole user
    if (req.method === "PUT" && url.pathname.startsWith("/api/users/")) {
      const body = await readBody(req);
      const index = users.findIndex((u) => u.id === id);
      if (index === -1) { res.statusCode = 404; return res.end(JSON.stringify({ error: "User not found" })); }
      users[index] = { id: id, name: body.name, age: body.age };
      await saveUsers(users);
      return res.end(JSON.stringify(users[index]));
    }

    // PATCH /api/users/3 → change only the fields that were sent
    if (req.method === "PATCH" && url.pathname.startsWith("/api/users/")) {
      const body = await readBody(req);
      const user = users.find((u) => u.id === id);
      if (!user) { res.statusCode = 404; return res.end(JSON.stringify({ error: "User not found" })); }
      if (body.name !== undefined) user.name = body.name;
      if (body.age !== undefined) user.age = body.age;
      await saveUsers(users);
      return res.end(JSON.stringify(user));
    }

    // DELETE /api/users/3 → remove the user
    if (req.method === "DELETE" && url.pathname.startsWith("/api/users/")) {
      const index = users.findIndex((u) => u.id === id);
      if (index === -1) { res.statusCode = 404; return res.end(JSON.stringify({ error: "User not found" })); }
      users.splice(index, 1);
      await saveUsers(users);
      res.statusCode = 204; // success, no body
      return res.end();
    }

    // the path exists, but not for this method
    if (url.pathname === "/api/users" || url.pathname.startsWith("/api/users/")) {
      res.statusCode = 405;
      return res.end(JSON.stringify({ error: "Method not allowed" }));
    }

    // no such route
    res.statusCode = 404;
    return res.end(JSON.stringify({ error: "Not found" }));
  } catch (err) {
    console.error("Request failed:", err.message);
    res.statusCode = 500;
    res.end(JSON.stringify({ error: "Something went wrong" }));
  }
});

server.listen(PORT, () => {
  console.log(`API → http://localhost:${PORT}/api/users`);
});
```

| Route | What happens | Writes the file? |
| --- | --- | --- |
| `GET /api/users` | return the array | no |
| `GET /api/users/:id` | `find` by id, or `404` | no |
| `POST /api/users` | next id → `push` | ✅ |
| `PUT /api/users/:id` | replace the element | ✅ |
| `PATCH /api/users/:id` | change sent fields | ✅ |
| `DELETE /api/users/:id` | `splice` → `204` | ✅ |

### Four lines worth understanding

```js
const url = new URL(req.url, "http://localhost");
const id = Number(url.pathname.split("/").pop()); // "/api/users/3" → 3
```

- `req.url` is `/api/users/3` — a string. `new URL` turns it into `pathname` (no `?query`) and `searchParams`.
- `.split("/").pop()` takes the **last** piece: `["", "api", "users", "3"]` → `"3"`.
- `Number("3")` → `3` so it can match `user.id`. For `/api/users/abc`, `Number("abc")` is `NaN`, which
  matches nothing → a clean `404`.
- The `GET /api/users` check **must** come before the `startsWith` check, or the list route would never run.

### Why the file is read on every request

1. `users.json` is the source of truth. Read once at startup and the API serves stale data forever.
2. `await saveUsers(users)` finishes **before** the response, so a `201` never lies about what's on disk.
3. `writeFile` → `.tmp` then `rename` is atomic: a crash can't leave half a JSON document.

### What we skipped on purpose

- **No validation.** A missing `name`, `age: "old"`, or an empty body all get stored. A broken JSON body
  throws → `catch` → `500` (not `400`). That's the trade-off: less code now, more trust in the client.
- **No `Allow` header** on `405` — the status is enough for this demo.
- **No CORS / `OPTIONS`** — `curl`, PowerShell and Postman don't need it. A browser page on another port
  does; that's the two `Access-Control-Allow-*` headers in `server.md` § 7, and `cors` on Day 16.
- **No locking** — two POSTs at the same moment can both read the same array and the second write wins,
  losing one record. A real database fixes that (Day 19+).

---

## 6 · Try it — and watch the file change

Seed `datas/users.json`:

```json
[
  { "id": 1, "name": "Rameem", "age": 40 },
  { "id": 2, "name": "Siam", "age": 25 }
]
```

```bash
node api.js          # → http://localhost:3000/api/users
```

In a second terminal, read the file after each step. The address bar only does GET — everything else needs
a client.

```bash
# 1. READ — file unchanged
curl -i http://localhost:3000/api/users
curl -i http://localhost:3000/api/users/1

# 2. CREATE → 201, note the returned id
curl -i -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -d '{"name":"Nischal","age":22}'
cat datas/users.json

# 3. REPLACE → 200 (send both fields)
curl -i -X PUT http://localhost:3000/api/users/3 \
  -H "Content-Type: application/json" \
  -d '{"name":"Nischal R.","age":23}'
cat datas/users.json

# 4. PARTIAL → 200 (one field; name survives)
curl -i -X PATCH http://localhost:3000/api/users/3 \
  -H "Content-Type: application/json" \
  -d '{"age":30}'
cat datas/users.json

# 5. DELETE → 204, no body; the record leaves the file
curl -i -X DELETE http://localhost:3000/api/users/3
cat datas/users.json
```

`-i` shows the status line and headers — that's what you're testing. On Windows, `curl` is a PowerShell
alias; use **`curl.exe`**.

### PowerShell

```powershell
Invoke-RestMethod http://localhost:3000/api/users
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/users `
  -ContentType 'application/json' -Body '{"name":"Nischal","age":22}'
Get-Content datas/users.json
```

### Prove it's really on disk

```bash
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" -d '{"name":"Persisted","age":44}'

# Ctrl+C, then:
node api.js
curl http://localhost:3000/api/users     # "Persisted" is still there
```

Restart no longer wipes your data — that's the whole difference from an in-memory array.

---

## 7 · Beginner mistakes

| Mistake | Why it hurts | Fix |
| --- | --- | --- |
| verbs in paths (`/getUsers`) | breaks the contract, no tooling can infer it | nouns + HTTP methods |
| `GET` that writes | not safe; prefetch or a crawler changes data | write in POST/PUT/PATCH/DELETE |
| `POST` to update | duplicates records | PUT (full) or PATCH (partial) |
| `PUT` sent like `PATCH` | missing fields are erased | send the whole object |
| trusting `body.id` | a client can overwrite other records | id from the URL |
| `nextId++` outside the server | resets on restart, collides with file ids | compute from `users` |
| answering before `await saveUsers` | client sees data that isn't saved yet | await the write |
| writing straight to `users.json` | crash mid-write → corrupt JSON | temp file + rename |
| `204` with a body | protocol violation | `204` + `res.end()` |
| `200` for "not found" | client can't branch on success | `404` |
| `500` for bad input | blames the server | validate → `400` (not in this demo) |
| stack trace in the response | leaks paths and versions | log it, send a generic message |

Also: CORS is **not** authentication. It only restricts browser callers; `curl` ignores it. Auth is Day 25–26.

---

## 8 · Cheat sheet

```js
// file = database
const readUsers = async () => JSON.parse(await fs.readFile(FILE, "utf8"));
await fs.writeFile(FILE + ".tmp", JSON.stringify(users, null, 2));
await fs.rename(FILE + ".tmp", FILE);            // atomic replace

// URL → value
const url = new URL(req.url, "http://localhost");
const id = Number(url.pathname.split("/").pop()); // "/api/users/3" → 3
url.searchParams.get("minAge");                   // ?minAge=30 → "30"

// one if per method, all in createServer
if (req.method === "GET"    && path === "/api/users")  { /* list */ }
if (req.method === "GET"    && path.startsWith("/api/users/")) { /* one | 404 */ }
if (req.method === "POST"   && path === "/api/users")  { /* body → id → push → save → 201 */ }
if (req.method === "PUT"    && path.startsWith("/api/users/")) { /* replace → save → 200 */ }
if (req.method === "PATCH"  && path.startsWith("/api/users/")) { /* sent fields → save → 200 */ }
if (req.method === "DELETE" && path.startsWith("/api/users/")) { /* splice → save → 204 */ }

// statuses
200 ok     201 created     204 deleted (no body)
404 unknown path/id        405 wrong method        500 server/file error
```

| Need | Code |
| --- | --- |
| read body | `let body = ""; for await (const c of req) body += c; JSON.parse(body)` |
| send JSON | `res.end(JSON.stringify(data))` (Content-Type set once at the top) |
| send status | `res.statusCode = 404;` **before** `res.end(...)` |
| next id | `Math.max(0, ...users.map((u) => u.id)) + 1` |
| find by id | `users.find((u) => u.id === id)` |
| replace | `users[index] = { id: id, name, age }` |
| remove | `users.splice(index, 1)` |

---

## 9 · Quick self-check

1. What is an API **contract**, and why does it outlive the code behind it?
2. Which methods are **safe**, and which are **idempotent**?
3. `PUT` vs `PATCH` — which one can erase a field you didn't send?
4. Why is `POST /api/createUser` weaker than `POST /api/users`?
5. `DELETE /api/users` when only GET/POST exist — what status?
6. Difference between `404` and `405` here?
7. Why compute the next id from `users` instead of a counter outside the server?
8. Why must `await saveUsers(users)` come before the response?
9. Why write `users.json.tmp` and rename instead of writing the file directly?
10. Why does the `GET /api/users` check come before the `startsWith` check?
11. `GET /api/users/abc` — what happens, and why not a crash?
12. What does this API do with `{ "name": "", "age": "old" }`? Why?

> Answers: (1) A stable agreement about URLs, methods, bodies, statuses and shapes — clients keep working while the server's insides change. (2) Safe: `GET` (and `HEAD`/`OPTIONS`). Idempotent: `PUT`, `DELETE`, in practice `PATCH`; `POST` is not. (3) `PUT` — a body without `age` replaces the record with no `age`, because nothing protects the missing field. `PATCH` only touches the fields it receives. (4) The path should name the resource; the method names the action — `/api/users` + POST is predictable and works with standard tooling. (5) `405 Method Not Allowed` (no `Allow` header in this compact version). (6) `404` = no route matches the path; `405` = the path exists but this method isn't handled there. (7) A module variable resets on restart and can collide with ids already in the file; the file is the source of truth. (8) So the client never receives `201` for data that isn't durable — a crash right after the response must not lose it. (9) `writeFile` can leave a truncated JSON file if the process dies mid-write; temp + rename means readers see the old or the new complete file. (10) Both conditions match `/api/users` — if the `startsWith` block ran first, `/api/users` would be treated as "one user" and return `404`. (11) `Number("abc")` is `NaN`, `find` returns nothing, so it answers `404` — no crash. (12) It stores them: there is no validation, so `name: ""` and `age: "old"` go into the file as-is. Adding validation means checking before `push` and returning `400`.

**Next — Day 16 (Express).** The same server, much shorter:

| Today (`node:http`) | Express |
| --- | --- |
| `if (method && path)` blocks | `app.get("/api/users/:id", handler)` |
| `url.pathname.split("/").pop()` | `req.params.id` |
| `url.searchParams.get("minAge")` | `req.query.minAge` |
| `readBody` + `JSON.parse` | `express.json()` → `req.body` |
| `res.statusCode = 201; res.end(...)` | `res.status(201).json(...)` |
| `users.json` read/write | Mongoose models (Day 20+) |

The contract you designed today is the part that survives.
