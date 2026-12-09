# Day 24 — Backend Mini Project

**Session length:** ~2.5–3 hours (one complete build)
**Goal of today:** Ship one API that a stranger can clone, run, and test from the README alone. No new
syntax — this is the week's exam: structure, contract, errors, and docs, all in one repo.

> **What changed since Day 23.** So far each day added a layer to a practice app. Today everything is one
> project you own: you pick the domain, the schema, the routes, and you're responsible for proving they work.
>
> **How this connects forward.** This repo is the base for Day 25–27 (auth) and Day 31 (deployment). Its README
> becomes your portfolio piece.

---

## 1 · The one idea — "done" means someone else can run it

Three tests a finished backend passes:

1. **Clean clone** — `npm install`, copy `.env.example` → `.env`, `npm run seed`, `npm run dev` — and it works.
2. **Contract** — every endpoint behaves as documented, including failures (`400`, `404`, `409`).
3. **Readable** — a classmate can find where a request goes without you explaining it.

If any of those needs you in the room, it isn't finished.

---

## 2 · Pick one domain (not both)

| | **Blog API** | **Task Manager API** |
| --- | --- | --- |
| Resources | `users`, `posts`, `comments` | `users`, `projects`, `tasks` |
| One-to-many | user → posts | project → tasks |
| Enums | `draft` / `published` | `todo` / `doing` / `done`, `low` / `high` |
| Pagination | posts list | tasks list |
| Nice extra | text search on title | filter by `dueAt` before today |

Scope for **either**: 2 collections, ~10 endpoints, auth fields stubbed (`author`/`owner` as an ObjectId for now).

| Endpoint | Method | Success | Must handle |
| --- | --- | --- | --- |
| list | `GET /api/posts` | `200` + envelope | filter, sort, page, `limit` clamp |
| read one | `GET /api/posts/:id` | `200` | `400` bad id, `404` |
| create | `POST /api/posts` | `201` | `400` + `details` |
| replace | `PUT /api/posts/:id` | `200` | `400`, `404` |
| patch | `PATCH /api/posts/:id` | `200` | `400`, `404` |
| delete | `DELETE /api/posts/:id` | `204` | `404` |
| secondary list | `GET /api/users/:id/posts` | `200` | `404` unknown user |

That's 7 routes covering every pattern from Days 16–23. Add one custom error case of your own — duplicate
title → `409` is the easiest.

---

## 3 · Structure

```text
blog-api/
├─ index.js                 app setup, middleware order, listen
├─ db.js                    mongoose.connect
├─ .env                     MONGO_URI (never committed)
├─ .env.example             MONGO_URI= (committed)
├─ .gitignore               node_modules, .env
├─ package.json             start / dev / seed scripts
├─ README.md                setup + endpoints
├─ API_DOCS.md              request/response examples
├─ postman/
│  └─ blog-api.postman_collection.json
├─ models/
│  ├─ User.js
│  └─ Post.js
├─ controllers/
│  ├─ userController.js
│  └─ postController.js
├─ routes/
│  ├─ userRoutes.js
│  └─ postRoutes.js
├─ middleware/
│  ├─ errorHandler.js
│  └─ notFound.js
├─ validators/
│  └─ postValidator.js
├─ errors/ApiError.js
├─ utils/asyncHandler.js
└─ seed.js                  idempotent sample data
```

`index.js` should be ~20 lines: middleware, mount routes, 404, error handler, connect, listen.

---

## 4 · README — copy this skeleton

````md
# Blog API

REST API for posts and users. Node.js · Express · MongoDB (Mongoose).

## Quick start

```bash
git clone <repo-url> && cd blog-api
npm install
cp .env.example .env      # then paste your Atlas connection string
npm run seed              # sample users + posts
npm run dev               # http://localhost:3000
```

## Environment

| Variable | Example | Required |
| --- | --- | --- |
| `MONGO_URI` | `mongodb+srv://…/blogdb` | ✅ |
| `PORT` | `3000` | optional |

## Endpoints

| Method | Path | Body | Success |
| --- | --- | --- | --- |
| GET | `/api/posts` | — | `200` `{ data, page, total, totalPages }` |
| GET | `/api/posts/:id` | — | `200` post |
| POST | `/api/posts` | `{ title, content, author }` | `201` post |
| PUT | `/api/posts/:id` | all fields | `200` post |
| PATCH | `/api/posts/:id` | any fields | `200` post |
| DELETE | `/api/posts/:id` | — | `204` |

## Errors

Every failure looks the same:

```json
{ "error": "Validation failed", "details": [{ "field": "title", "message": "title is required" }] }
```

`400` bad input · `404` not found · `409` duplicate · `500` server error.

## Testing

Import `postman/blog-api.postman_collection.json`, set `{{baseUrl}}`, Run folder.
````

If the reader can follow it without asking you a question, it passes.

---

## 5 · Three files people forget

```text
# .gitignore
node_modules/
.env
*.log
```

```text
# .env.example  (committed — values empty)
MONGO_URI=
PORT=3000
```

```js
// seed.js — safe to run twice
await User.deleteMany({});
await Post.deleteMany({});
const users = await User.insertMany([{ name: "A", email: "a@x.com" }, { name: "B", email: "b@x.com" }]);
await Post.insertMany([...]);
console.log("seeded");
process.exit(0);
```

Also: `npm run seed` in `package.json`, and a `PORT` fallback so a missing env var doesn't crash on port 3000.

---

## 6 · Definition of done

- [ ] Clean clone works: install → `.env` → seed → dev
- [ ] All 7 endpoints return the documented status + shape
- [ ] `GET /api/posts?page=2&limit=5` envelope is correct (`total`, `totalPages`)
- [ ] Validation failures → `400` with `details`
- [ ] Bad ObjectId → `400`; missing id → `404`; duplicate → `409`
- [ ] No `try/catch` in controllers (`asyncHandler` everywhere)
- [ ] No secret in git: `git log -p | Select-String MONGO_URI` finds nothing
- [ ] README + `API_DOCS.md` + exported Postman collection in the repo
- [ ] Peer test: a classmate runs it and reports zero setup questions

### Peer test (15 min, swap repos)

1. Clone, follow the README **without help** — note every place you got stuck.
2. Run the collection; screenshot the red requests.
3. Try to break it: `/api/posts/abc`, `limit=999999`, `title: ""`, unknown route, no `Content-Type`.
4. Write 3 lines: what worked, what broke, one fix.

---

## 7 · Submit

```bash
git checkout -b feature/backend-mini-project
git add .
git commit -m "Backend mini project: blog API with validation, pagination, docs"
git push -u origin feature/backend-mini-project
# open a PR, self-review the diff, merge
```

Push to GitHub, put the repo link in the class channel, share the Postman collection with one classmate.

---

## 8 · Quick self-check

1. Why does the README start with commands instead of a feature list?
2. Why is `.env.example` committed but `.env` ignored?
3. What does "idempotent seed" mean, and why does it matter on a fresh clone?
4. Which endpoint proves your pagination is real, and what do you check?
5. Why is a duplicate title a `409` and not a `400`?
6. Where does `GET /api/posts/abc` get turned into a `400`?
7. What is the fastest way to prove no secret is in the history?
8. Why is the peer test the real acceptance test?

> Answers: (1) A new developer wants to run it in 60 seconds; features are the second question. (2) The example documents the required variables without exposing the real connection string. (3) Running it twice leaves the same data instead of duplicating or crashing; it makes "clean clone → seed → run" reliable. (4) `?page=2&limit=5` — check item count, `page`, `total`, and `totalPages`. (5) The request is well-formed but conflicts with existing state — that's `409`, not bad syntax. (6) Mongoose throws a `CastError`, `asyncHandler` forwards it, and the central `errorHandler` maps it to `400`. (7) `git log -p` / grep the history for the connection string — not just the working tree. (8) Your own tests prove what you expected; a stranger proves whether the docs and errors are actually usable.

---

**Next — Day 25.** Auth concepts: hashing with bcrypt, JWT structure, sessions vs tokens. Your mini project's
`author` field stops being a stub.
