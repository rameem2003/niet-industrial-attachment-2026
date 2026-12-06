# Day 18 — REST API Design + Postman / Thunder Client

**Session length:** ~2.5–3 hours
**Goal of today:** Turn the notes API into a **documented contract** — correct REST naming, the right status
codes, and a Postman collection someone else can run without asking you a question.

> **What changed since Day 17.** The code works; today is about being *predictable*. A stranger (or your
> future self) should be able to guess the URL, the method, the body and the status code before reading your
> code — and prove it with a saved request.
>
> **How this connects forward.** This contract moves to MongoDB on Day 19–20 without changing a single URL.
> On Day 24 you hand the same docs to a classmate to test.

---

## 1 · The one idea — REST is a naming agreement

| Piece | Names the | Examples |
| --- | --- | --- |
| URL | the **thing** (noun, plural) | `/api/notes`, `/api/users/3` |
| Method | the **action** | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` |
| Status code | the **outcome** | `200`, `201`, `204`, `400`, `404`, `500` |

| ❌ Weak | ✅ REST |
| --- | --- |
| `GET /api/getAllNotes` | `GET /api/notes` |
| `POST /api/createNote` | `POST /api/notes` |
| `POST /api/deleteNote/3` | `DELETE /api/notes/3` |
| `GET /api/notes/3/changeTitle?x=y` | `PATCH /api/notes/3` |
| `GET /api/note_list` | `GET /api/notes` |

Filters and paging are **query strings**, not new paths: `/api/notes?done=true&page=2&limit=10`.
The id belongs to the server; the client never sends it in a `POST` body.

---

## 2 · Status codes worth memorising

| Code | Means | When |
| --- | --- | --- |
| `200` | OK | read, update, delete-with-body |
| `201` | Created | after `POST`, with the new object |
| `204` | No Content | after `DELETE` — no body at all |
| `400` | Bad Request | missing/invalid field, broken JSON |
| `401` | Unauthorized | no token / bad token |
| `403` | Forbidden | token fine, not allowed (Day 27) |
| `404` | Not Found | unknown id **or** unknown route |
| `409` | Conflict | duplicate (e.g. same title) |
| `500` | Server Error | your bug, not the client's |

Rule of thumb: **4xx = the client made a mistake, 5xx = you did.** Never answer `200` for a failure — the
client can't branch on it.

---

## 3 · Versioning and consistency

- Prefix everything: `/api/...`. When the contract must break, put `/api/v2/...` beside v1 — don't rename v1.
- One error shape everywhere: `{ "error": "Note not found" }`.
- One date format: ISO 8601 (`2026-12-06T10:00:00.000Z`), always UTC.
- Always plural: `/notes`, `/users` — `/note/3` mixes conventions.
- No verbs in the URL; the method is the verb.

---

## 4 · Postman / Thunder Client

Workflow that scales past three endpoints:

1. **Collection** per project — save every request, so testing is repeatable.
2. **Environment** with `baseUrl = http://localhost:3000`. Every URL becomes `{{baseUrl}}/api/notes`.
   Switching local → deployed is then one value.
3. **Folders** per resource, requests in CRUD order.
4. **Tests** tab — assert, don't eyeball:

```js
// POST /api/notes → Tests tab
pm.test("201 created", () => pm.response.to.have.status(201));
pm.test("returns an id", () => pm.expect(pm.response.json()).to.have.property("id"));

// save it for the next request
pm.collectionVariables.set("noteId", pm.response.json().id);
```

```js
// GET /api/notes/{{noteId}} → Tests tab
pm.test("200 ok", () => pm.response.to.have.status(200));
```

5. **Run the folder** (Collection Runner) — every endpoint, in order, green ticks. That's a free health check
   after every code change.

Thunder Client (VS Code extension) works the same way: collections, environment variables, tests.

---

## 5 · `API_DOCS.md` — the minimum

```md
# Notes API

Base URL: http://localhost:3000/api

## GET /notes
All notes. Optional: ?done=true&search=text
200 → [{ "id": 1, "title": "Buy milk", "done": false }]

## GET /notes/:id
200 → one note · 404 → { "error": "Note not found" }

## POST /notes
Body: { "title": "Buy milk" }
201 → the created note · 400 → { "error": "title is required" }

## PATCH /notes/:id
Body: { "title": "Buy oat milk", "done": true } — any subset
200 → the updated note · 404 → not found

## DELETE /notes/:id
204 → no body · 404 → not found
```

If a client can read this and use the API without opening your code, the docs are done.

---

## 6 · Checklist before calling it finished

- [ ] Every resource is a plural noun, no verbs in URLs
- [ ] `POST` → `201`, `DELETE` → `204`, errors → `400`/`404`/`500`
- [ ] Every request saved in a collection, using `{{baseUrl}}`
- [ ] At least one test assertion per request
- [ ] `API_DOCS.md` matches the real responses (copy-paste one real response as proof)
- [ ] Broken id tested: `GET /api/notes/abc` and `/api/notes/999` → `404`
- [ ] One failing request ran too — you watched it fail correctly

---

## 7 · Quick self-check

1. Which URL is REST: `/api/getNotes` or `/api/notes`? Why?
2. Status for "note created"? Status for "note deleted, nothing to return"?
3. `/api/notes?done=true` — is `done` a param, a query, or a body?
4. Why is `200` a bad answer for "not found"?
5. What does an environment variable like `{{baseUrl}}` save you?
6. `404` vs `500` — who is at fault in each?
7. Why version an API instead of renaming endpoints?
8. Why is `PATCH /api/notes/3` better than `POST /api/changeNoteTitle/3`?

> Answers: (1) `/api/notes` — the path names the resource, the method names the action. (2) `201` and `204`. (3) A query string, read with `req.query.done`; the body is only for create/update. (4) The client can't tell success from failure without parsing the body, and caches/tools treat it as success. (5) One place to switch from `localhost` to the deployed URL, and the collection stays identical. (6) `404` = the client asked for something that isn't there; `500` = the server crashed or failed internally. (7) Existing clients keep working while v2 changes shape. (8) The URL stays a noun; the HTTP method says what to do, so tools and other developers already understand it.

---

## 8 · Practice (25–35 min)

Take the Day 17 notes API:

1. Rename anything that isn't REST (`/getNotes` style) and fix the status codes.
2. Build a Postman/Thunder Client collection: `GET all`, `GET one`, `POST`, `PATCH`, `DELETE`, plus two failure
   cases (`/abc`, `/999`).
3. Add `{{baseUrl}}` to an environment; switch it between two ports and confirm nothing else changes.
4. Add the `201` + `id` assertions, then run the whole folder in the Collection Runner.
5. Write `API_DOCS.md` from the real responses.

```bash
git add . && git commit -m "Day 18: REST contract + Postman collection + API docs"
```

**Next — Day 19.** The data leaves memory: MongoDB Atlas, documents and collections, and CRUD by hand in
Compass — before Mongoose writes any of it for you.
