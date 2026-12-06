# Day 17 — Express Routing & Middleware

**Session length:** ~2.5–3 hours
**Goal of today:** Split yesterday's single file into `routes/` + `controllers/`, mount them with
`express.Router()`, and understand middleware as a pipeline — including the error handler that catches everything.

> **What changed since Day 16.** Day 16 had every route inline in `index.js`. Today the API is a folder
> structure: one file per resource, functions that only do the work, and middleware that runs before or after
> every request.
>
> **How this connects forward.** This folder layout is exactly what Day 20 (Mongoose) and the capstone use.
> The error handler from today becomes "centralized error handling" on Day 23.

---

## 1 · The one idea — a request walks through a list of functions

```text
request → logger → express.json → auth → route handler → response
                     │
                     └─ any of them can call next(err) → error handler → response
```

A **middleware** is just a function with three arguments:

```js
function logger(req, res, next) {
  console.log(`${req.method} ${req.url}`);
  next(); // hand over to the next function
}
```

- `next()` → continue.
- `next(err)` → skip to the error handler.
- No `next()`, no response → the request **hangs** until it times out.
- `app.use(fn)` registers it for **every** method and path.

---

## 2 · Middleware you already use

```js
app.use(express.json());                       // parse JSON bodies
app.use(express.urlencoded({ extended: true })); // parse HTML form posts
app.use(express.static("public"));             // serve files
```

Order = execution order. `express.json()` must come **before** any route that reads `req.body`.

### Custom ones worth writing once

```js
// logging
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl}`);
  next();
});

// auth stub — real JWT arrives Day 26
function requireAuth(req, res, next) {
  const token = req.headers.authorization;
  if (token !== "Bearer secret123") return res.status(401).json({ error: "Unauthorized" });
  next();
}

app.get("/api/admin", requireAuth, (req, res) => res.json({ ok: true })); // route-level
```

Also: `morgan` (logging), `cors` (browser access) — one line each once you know what they do.

---

## 3 · `express.Router()` — one file per resource

```js
// routes/notes.js
const express = require("express");
const router = express.Router();
const notes = []; // in-memory for today — Day 20 moves this to MongoDB
let nextId = 1;

router.get("/", (req, res) => res.json(notes));

router.get("/:id", (req, res) => {
  const note = notes.find((n) => n.id === Number(req.params.id));
  if (!note) return res.status(404).json({ error: "Note not found" });
  res.json(note);
});

router.post("/", (req, res) => {
  const note = { id: nextId++, title: req.body.title, done: false };
  notes.push(note);
  res.status(201).json(note);
});

router.patch("/:id", (req, res) => {
  const note = notes.find((n) => n.id === Number(req.params.id));
  if (!note) return res.status(404).json({ error: "Note not found" });
  if (req.body.title !== undefined) note.title = req.body.title;
  if (req.body.done !== undefined) note.done = req.body.done;
  res.json(note);
});

router.delete("/:id", (req, res) => {
  const index = notes.findIndex((n) => n.id === Number(req.params.id));
  if (index === -1) return res.status(404).json({ error: "Note not found" });
  notes.splice(index, 1);
  res.sendStatus(204);
});

module.exports = router;
```

```js
// index.js
const express = require("express");
const app = express();

app.use(express.json());
app.use("/api/notes", require("./routes/notes")); // prefix lives here, once

app.use((req, res) => res.status(404).json({ error: "Not found" }));
app.use(errorHandler);

app.listen(3000, () => console.log("http://localhost:3000"));
```

| File | Holds |
| --- | --- |
| `routes/notes.js` | URL + method → which controller |
| `controllers/notes.js` | the actual logic (`listNotes`, `createNote`, …) |
| `index.js` | app setup, middleware order, mounting |

```text
src/
├─ index.js
├─ routes/notes.js
└─ controllers/notes.js
```

**Why bother?** `index.js` stays ~15 lines no matter how many resources you add, and a bug is in one obvious file.

---

## 4 · Error handling — one place, four arguments

```js
// controllers
async function createNote(req, res, next) {
  try {
    // ...work
  } catch (err) {
    next(err); // hand it to the error handler
  }
}

// index.js — LAST middleware, and it must have 4 params
function errorHandler(err, req, res, next) {
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
}
```

- Express recognises an error handler by the **fourth** argument — remove `next` and it becomes a normal
  middleware that never runs.
- `next(err)` skips every remaining normal middleware and route.
- A `404` handler is a normal middleware **after** all routes; an error handler is the last one.
- Never send the stack trace to the client; log it, send a generic message.

---

## 5 · Quick self-check

1. What happens if a middleware never calls `next()` and never responds?
2. How does Express tell an error handler apart from normal middleware?
3. Why must `express.json()` come before the routes?
4. What does `app.use("/api/notes", notesRouter)` do to the router's paths?
5. Where is the 404 handler placed, and why?
6. `next(err)` vs `next()`?
7. Why move logic into `controllers/` when routes could hold it?
8. What status should a route-level auth stub return when the token is missing?

> Answers: (1) The request hangs until the client times out. (2) It has four parameters (`err, req, res, next`). (3) Routes that read `req.body` would see `undefined`, because nothing parsed the stream yet. (4) It prefixes every route inside with `/api/notes`, so `router.get("/:id")` serves `/api/notes/:id`. (5) Right after all routes and before the error handler — it must catch only URLs nothing else matched. (6) `next()` continues to the next middleware; `next(err)` jumps straight to the error handler. (7) So setup, routing and logic can be read and tested separately, and `index.js` never grows. (8) `401` with an `error` message.

---

## 6 · Practice (25–35 min)

Convert the Day 16 quotes API into a notes CRUD app in `class17/`:

1. `routes/notes.js` + `controllers/notes.js` + `index.js`.
2. All five routes: list, get one, create `201`, patch, delete `204`.
3. Add the logger middleware and confirm every request prints one line.
4. Add `requireAuth` to **only** `DELETE`, test with and without the header.
5. Throw an error inside one controller on purpose, confirm the client gets `500` and the terminal shows the
   real error.

```bash
git add . && git commit -m "Day 17: notes CRUD with router + middleware"
```

**Next — Day 18.** Stop writing code and start treating the API as a product: a documented REST contract,
tested request by request in Postman.
