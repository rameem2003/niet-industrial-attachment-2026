# Day 23 — Error Handling & Validation (Backend)

**Session length:** ~2.5–3 hours
**Goal of today:** One error shape for the whole API, one place that decides status codes, and validation that
runs before the controller. No `try/catch` in every handler.

> **What changed since Day 22.** Every controller had its own `try/catch`, its own `{ error }` shape, and a
> `CastError` from `/api/posts/abc` came back as `500`. Today all of that moves into two small files.
>
> **How this connects forward.** The mini project (Day 24) and the auth days (25–27) reuse this exact structure:
> `ApiError` + `asyncHandler` + `validate` + `errorHandler`.

---

## 1 · The one idea — throw anywhere, answer in one place

```text
controller → throw new ApiError(404, "Post not found")
                     │
                     ▼
              asyncHandler catches → next(err)
                     │
                     ▼
              errorHandler decides the status + JSON
```

Two rules:

1. **One shape**: `{ "error": "message", "details": [...] }` — always.
2. **Log the real error, send a safe one.** The stack trace is for your terminal, never the client.

---

## 2 · `ApiError` — an error that knows its status

```js
// errors/ApiError.js
class ApiError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true; // "expected" — safe to show the message
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = ApiError;
```

```js
// in a controller
const post = await Post.findById(req.params.id);
if (!post) throw new ApiError(404, "Post not found");

if (post.author.toString() !== req.user.id) throw new ApiError(403, "Not your post");
```

`isOperational` separates "the client asked for something wrong" (`400`/`404`/`403`) from "my code broke"
(`500`). Only operational errors may show their message to the user.

---

## 3 · `asyncHandler` — delete every `try/catch`

```js
// utils/asyncHandler.js
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
```

```js
// before — 9 lines, repeated 5 times
exports.getOne = async (req, res, next) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: "Post not found" });
    res.json(post);
  } catch (err) { next(err); }
};

// after — 4 lines, and errors can simply be thrown
exports.getOne = asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id);
  if (!post) throw new ApiError(404, "Post not found");
  res.json(post);
});
```

Three things this buys you: no forgotten `next(err)`, `throw` works everywhere, and error handling is testable
in one place.

---

## 4 · Validation before the controller

### Option A — `express-validator` (most common)

```bash
npm i express-validator
```

```js
// validators/post.js
const { body, validationResult } = require("express-validator");

const validatePost = [
  body("title").trim().notEmpty().withMessage("title is required").isLength({ max: 120 }),
  body("content").trim().notEmpty().withMessage("content is required"),
  body("status").optional().isIn(["draft", "published"]),
  body("tags").optional().isArray(),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: "Validation failed",
        details: errors.array().map((e) => ({ field: e.path, message: e.msg })),
      });
    }
    next();
  },
];

module.exports = validatePost;
```

```js
router.post("/", validatePost, asyncHandler(createPost));
```

### Option B — Joi (schema object)

```js
const Joi = require("joi");

const postSchema = Joi.object({
  title: Joi.string().trim().max(120).required(),
  content: Joi.string().required(),
  status: Joi.string().valid("draft", "published"),
  tags: Joi.array().items(Joi.string()),
});

// inside a middleware or the controller
const { error, value } = postSchema.validate(req.body, { abortEarly: false });
if (error) {
  return res.status(400).json({
    error: "Validation failed",
    details: error.details.map((d) => ({ field: d.path.join("."), message: d.message })),
  });
}
```

Both do the same job; pick one per project, never mix messages formats.

---

## 5 · The error handler that knows Mongoose

```js
// middleware/errorHandler.js
function errorHandler(err, req, res, next) {
  // 1. Mongoose: schema validation failed (required, enum, min…)
  if (err.name === "ValidationError") {
    const details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return res.status(400).json({ error: "Validation failed", details });
  }

  // 2. Mongoose: "/api/posts/abc" is not an ObjectId
  if (err.name === "CastError") {
    return res.status(400).json({ error: `Invalid ${err.path}` });
  }

  // 3. MongoDB: unique index hit
  if (err.code === 11000) {
    return res.status(409).json({ error: "Already exists", details: err.keyValue });
  }

  // 4. our own errors
  const status = err.statusCode ?? 500;
  if (status >= 500) console.error(err); // full stack in the terminal only
  res.status(status).json({
    error: status >= 500 ? "Something went wrong" : err.message,
  });
}

module.exports = errorHandler;
```

```js
// index.js — order matters
app.use("/api/posts", postRoutes);
app.use((req, res) => res.status(404).json({ error: "Route not found" })); // 404
app.use(errorHandler);                                                    // last, 4 args
```

| What happened | Before | Now |
| --- | --- | --- |
| `title` missing | `500` | `400` + field list |
| `/api/posts/abc` | `500` | `400 Invalid _id` |
| duplicate email | `500` | `409` |
| post not found | `200`/`404` mixed | `404` via `ApiError` |
| `throw new Error("x")` | `500` + leaked stack | `500`, generic message |

---

## 6 · Testing errors is the job

For every endpoint, three requests:

```bash
# happy path
curl -i -X POST http://localhost:3000/api/posts \
  -H "Content-Type: application/json" \
  -d '{"title":"Hello","content":"World","author":"<userId>"}'

# validation failure → 400 + details
curl -i -X POST http://localhost:3000/api/posts \
  -H "Content-Type: application/json" -d '{"content":"World"}'

# bad id → 400, missing id → 404
curl -i http://localhost:3000/api/posts/abc
curl -i http://localhost:3000/api/posts/000000000000000000000000
```

Check the **status** and the **shape** — a `400` with `{ "error": "Validation failed", "details": [...] }`
is the deliverable.

---

## 7 · Quick self-check

1. Why `isOperational` on `ApiError`?
2. What does `asyncHandler` actually wrap, and what does `.catch(next)` do?
3. Without `asyncHandler`, what happens to a thrown error in an `async` controller?
4. Which error do you get for `findById("abc")`, and which status fits?
5. `ValidationError` vs `E11000` — why aren't they the same?
6. Why send `"Something went wrong"` instead of `err.message` for a `500`?
7. Where do the 404 handler and the error handler sit, and in what order?
8. `abortEarly: false` in Joi — why?

> Answers: (1) It marks errors you expected (bad input), so the handler knows it can safely show the message. (2) Any async handler; `.catch(next)` forwards a rejected promise to Express's error middleware. (3) The promise rejects with nobody listening — Express 4 leaves the request hanging (Express 5 forwards it automatically, but the wrapper still keeps behaviour explicit). (4) `CastError` → `400`. (5) `ValidationError` is Mongoose checking values before the write; `E11000` is MongoDB rejecting a duplicate index — a database fact, not a schema rule. (6) `err.message` on an unexpected error can leak file paths, query text or packages. (7) 404 first (normal middleware, after routes), error handler last with four parameters. (8) So one response lists **every** invalid field instead of only the first.

---

## 8 · Practice (30–40 min)

Harden the Day 22 Blog API:

1. Add `ApiError`, `asyncHandler`, and remove every `try/catch` from the controllers.
2. Add `validatePost` to `POST` and `PATCH`; test: no title, title of 200 chars, `status: "publish"`.
3. Wire the four Mongoose branches into `errorHandler`; test `/abc`, a missing id, and a duplicate email.
4. Add the 404 route handler and confirm a typo'd URL answers `{ "error": "Route not found" }`.
5. Save all failure requests in the Postman folder — status + shape asserted.

```bash
git add . && git commit -m "Day 23: centralized errors + request validation"
```

**Next — Day 24.** No new syntax: take the API, pick Blog or Task Manager, finish it, document it, and hand it
to a classmate to break.
