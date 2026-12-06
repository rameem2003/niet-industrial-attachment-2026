# Day 16 — Express.js Basics

**Session length:** ~2.5–3 hours
**Goal of today:** Replace yesterday's 100-line `node:http` server with ~15 lines of Express. Same HTTP, less
plumbing: routes, `req.params` / `req.query` / `req.body`, and one-line JSON responses.

> **What changed since Day 15.** Yesterday you split the URL with `split("/")`, read the body with
> `for await (const chunk of req)`, and set headers by hand for every response. Express is a thin layer over
> `node:http` that does exactly those three jobs — and nothing else.
>
> **How this connects forward.** Days 17–18 are still Express: routers, middleware, testing. Day 19 leaves the
> server alone and moves the data into MongoDB.

---

## 1 · The one idea — Express is `node:http` with the boring parts done

| Yesterday (raw `node:http`) | Today (Express) |
| --- | --- |
| `pathname.split("/").pop()` | `req.params.id` |
| `new URL(req.url, …).searchParams.get("x")` | `req.query.x` |
| `for await (const c of req) body += c; JSON.parse(body)` | `express.json()` → `req.body` |
| `res.writeHead(200, { "Content-Type": "application/json" })` | `res.json(data)` |
| `if (method && path)` chain | `app.get("/api/users", handler)` |
| manual `404` tail | one `app.use` at the bottom |

Everything Express does is still HTTP. Learn the shortcut, but remember what it shortens.

---

## 2 · Setup

```bash
mkdir quotes-api && cd quotes-api
npm init -y
npm i express
```

```json
{
  "scripts": {
    "start": "node index.js",
    "dev": "node --watch index.js"
  }
}
```

`node --watch` (Node 20+) restarts on save — no nodemon needed.

```js
// index.js
const express = require("express");

const app = express();
app.use(express.json()); // parse JSON bodies → req.body

app.get("/", (req, res) => res.send("Quotes API is running"));

app.listen(3000, () => console.log("http://localhost:3000"));
```

`res.send` returns text here. For an object, use `res.json` — it sets the header and stringifies for you.

---

## 3 · The three inputs

| Where the value comes from | Read it with | Example URL / body |
| --- | --- | --- |
| part of the path | `req.params.id` | `GET /api/quotes/3` |
| after the `?` | `req.query.author` | `GET /api/quotes?author=tolkien` |
| the request body | `req.body.title` | `POST /api/quotes` + JSON body |

```js
app.get("/api/quotes/:id", (req, res) => {
  const quote = quotes.find((q) => q.id === Number(req.params.id)); // params are strings
  if (!quote) return res.status(404).json({ error: "Quote not found" });
  res.json(quote);
});

app.get("/api/quotes", (req, res) => {
  const author = req.query.author; // undefined when there is no ?author=
  res.json(author ? quotes.filter((q) => q.author === author) : quotes);
});

app.post("/api/quotes", (req, res) => {
  const { text, author } = req.body; // needs express.json() above
  const quote = { id: quotes.length + 1, text, author };
  quotes.push(quote);
  res.status(201).json(quote); // 201 = created
});
```

### Responses

| Need | Code |
| --- | --- |
| object / array | `res.json(data)` → `200` |
| created | `res.status(201).json(data)` |
| no body | `res.sendStatus(204)` or `res.status(204).end()` |
| plain text / HTML | `res.send("hi")` |
| redirect | `res.redirect("/login")` |
| error | `res.status(400).json({ error: "..." })` |

`res.json` ends the response. Don't write after it — and `return` the call so the function stops.

---

## 4 · Static files and project shape

```js
app.use(express.static("public")); // public/logo.png → /logo.png
```

```text
quotes-api/
├─ index.js            app setup, listen
├─ routes/             one file per resource (Day 17)
├─ controllers/        route logic (Day 17)
├─ public/             images, css, a quick test page
└─ package.json
```

Day 16 can live in one file. From Day 17 each resource gets its own router and controller — that's when the
folder list above starts to pay off.

---

## 5 · Order matters

Express runs handlers **top to bottom** and stops at the first one that sends a response.

```js
app.get("/api/quotes", listQuotes);
app.get("/api/quotes/:id", getQuote);
app.use((req, res) => res.status(404).json({ error: "Not found" })); // last
```

- `/:id` must come **after** the fixed route, or `/api/quotes` would be read as an id.
- The final `app.use` catches everything no route matched. Put it last, always.

---

## 6 · Quick self-check

1. What does `app.use(express.json())` actually do, and why is `req.body` empty without it?
2. `req.params.id` is always a string — what breaks if you compare it to `quote.id` without converting?
3. Difference between `req.params`, `req.query`, `req.body`?
4. What status code for "created", and which method pairs with it?
5. Why must `res.status(404).json(...)` be `return`ed inside a handler?
6. What does `express.static("public")` map `/logo.png` to?
7. Why does the 404 handler go last?

> Answers: (1) It reads the request stream once and `JSON.parse`s it into `req.body`; without it Express doesn't touch the body, so `req.body` is `undefined`. (2) `"3" === 3` is `false`, so a real record looks missing — `Number(...)` first. (3) Path segments, the `?key=value` part, and the parsed request body. (4) `201`, from `POST`. (5) Without `return` the function keeps running and may call `res.json` a second time → "headers already sent". (6) `public/logo.png`. (7) Because it matches every URL; placed earlier it would swallow all real routes.

---

## 7 · Practice (20–30 min)

Build `quotes-api` in `class16/`:

1. `GET /api/quotes` — all quotes; support `?author=` filtering.
2. `GET /api/quotes/:id` — one quote or `404`.
3. `POST /api/quotes` — `{ "text": "...", "author": "..." }`, answer `201` with the new id.
4. Test all three with `curl.exe` / Postman, and check the status code — not just the body.
5. Stretch: `GET /api/quotes/random` **above** `/:id`, and explain why the order matters.

```bash
git add . && git commit -m "Day 16: Express quotes API"
```

**Next — Day 17.** The single file splits into `routes/` + `controllers/`, `express.Router()` mounts them, and
middleware gets the spotlight (logging, `express.json`, error handling).
