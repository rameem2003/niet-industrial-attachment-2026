# Day 22 — Full CRUD API with MongoDB

**Session length:** ~2.5–3 hours
**Goal of today:** Build a complete Blog Post API — create, list with filtering/sorting/pagination, get by id,
update, delete — with a schema you'd actually keep.

> **What changed since Day 21.** Notes were a teaching toy. A blog post has a real shape: author, tags, status,
> timestamps — and a list endpoint that must stay fast when there are 500 posts, not 5.
>
> **How this connects forward.** Day 23 hardens this API (validation + one error shape). Day 24 turns it into
> the backend mini project you hand to a classmate.

---

## 1 · The one idea — paginate or drown

```text
GET /api/posts?page=2&limit=5&tag=js&status=published&sort=oldest
                 │       │       │        │              │
                 └─ skip ┘       └ filter ┘              └ order
```

`skip` + `limit` + a `total` count is the whole trick. Return a small envelope, not a bare array, so the client
knows there are more pages:

```json
{ "data": [ ... ], "page": 2, "limit": 5, "total": 12, "totalPages": 3 }
```

---

## 2 · The schema

```js
// models/Post.js
const mongoose = require("mongoose");

const postSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    content: { type: String, required: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    tags: { type: [String], default: [] },
    status: { type: String, enum: ["draft", "published"], default: "draft" },
  },
  { timestamps: true }
);

postSchema.index({ title: "text", content: "text" }); // optional: search index
module.exports = mongoose.model("Post", postSchema);
```

| Field | Why it's designed this way |
| --- | --- |
| `title` + `maxlength` | a 5000-character title breaks every UI |
| `author` ref | one user, many posts — Day 21's rule |
| `tags: [String]` | filtering by tag is the most common list query |
| `status` enum | drafts must never show in the public list |
| `timestamps` | `createdAt` is the default sort for a blog |

---

## 3 · The list endpoint — filter, sort, page

```js
// utils/escapeRegex.js — a user's search text must not become a regex
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
module.exports = escapeRegex;
```

```js
// controllers/postController.js
exports.list = asyncHandler(async (req, res) => {
  // 1. page + limit, always sane numbers
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));
  const skip = (page - 1) * limit;

  // 2. filters — only the ones you allow
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.tag) filter.tags = req.query.tag;
  if (req.query.author) filter.author = req.query.author;
  if (req.query.search) {
    filter.title = { $regex: escapeRegex(req.query.search), $options: "i" };
  }

  // 3. sort — a whitelist, never raw user input
  const sort = req.query.sort === "oldest" ? { createdAt: 1 } : { createdAt: -1 };

  // 4. two queries in parallel
  const [data, total] = await Promise.all([
    Post.find(filter)
      .populate("author", "name")
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .select("title status tags createdAt author"),
    Post.countDocuments(filter),
  ]);

  res.json({ data, page, limit, total, totalPages: Math.ceil(total / limit) });
});
```

Four habits in that function:

- **Clamp `limit`** — `?limit=1000000` must not be honoured.
- **Whitelist filters** — `?password[$ne]=null` style injection is not a filter you wrote.
- **Whitelist sort** — a raw `sort` string lets a client order by any field.
- **Escape the search** — otherwise `?search=(` throws and `.*` matches everything.

---

## 4 · The other four endpoints

```js
exports.getOne = asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id).populate("author", "name email");
  if (!post) return res.status(404).json({ error: "Post not found" });
  res.json(post);
});

exports.create = asyncHandler(async (req, res) => {
  const post = await Post.create({
    title: req.body.title,
    content: req.body.content,
    author: req.user.id,       // from auth later; for now req.body.author
    tags: req.body.tags,
    status: req.body.status,
  });
  res.status(201).json(post);
});

exports.replace = asyncHandler(async (req, res) => {
  // PUT: every required field must be present
  const { title, content, tags, status } = req.body;
  if (!title || !content) {
    return res.status(400).json({ error: "title and content are required" });
  }
  const post = await Post.findByIdAndUpdate(
    req.params.id,
    { title, content, tags, status },
    { new: true, runValidators: true, overwrite: false }
  );
  if (!post) return res.status(404).json({ error: "Post not found" });
  res.json(post);
});

exports.update = asyncHandler(async (req, res) => {
  // PATCH: change only what was sent
  const post = await Post.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });
  if (!post) return res.status(404).json({ error: "Post not found" });
  res.json(post);
});

exports.remove = asyncHandler(async (req, res) => {
  const post = await Post.findByIdAndDelete(req.params.id);
  if (!post) return res.status(404).json({ error: "Post not found" });
  res.status(204).end();
});
```

| Endpoint | Success | Failure paths |
| --- | --- | --- |
| `GET /api/posts` | `200` + envelope | `400` bad page/limit (optional) |
| `GET /api/posts/:id` | `200` | `400` bad id, `404` missing |
| `POST /api/posts` | `201` | `400` validation |
| `PUT /api/posts/:id` | `200` | `400`, `404` |
| `PATCH /api/posts/:id` | `200` | `400`, `404` |
| `DELETE /api/posts/:id` | `204` | `404` |

---

## 5 · Sorting, projecting, counting — details that matter

- `.select("title status createdAt")` — send less; the list view doesn't need `content`.
- `.populate("author", "name")` — never send the author's email in a public list.
- `sort: { createdAt: -1 }` — newest first; ISO dates sort correctly because they're `Date` objects.
- `totalPages: Math.ceil(total / limit)` — `12 / 5` = `3` pages (last one partly filled).
- Empty result is **not** an error: `200 { data: [], total: 0 }`.
- `skip` grows expensive on huge collections; real systems page by `_id` cursor instead. Not needed here —
  just know why the pattern exists.

---

## 6 · Quick self-check

1. Why return `{ data, page, total, totalPages }` instead of a bare array?
2. Formula for `skip` given page 3, limit 10?
3. Why clamp `limit` to a maximum?
4. Why whitelist `sort` instead of using `req.query.sort` directly?
5. What breaks if you pass raw user text into `$regex`?
6. `PUT` vs `PATCH` here — which one requires every field?
7. `total: 0` — status code and body?
8. Why `.select(...)` in the list but full fields in `getOne`?

> Answers: (1) The client can render "page 2 of 3", disable Next, and know the collection size without a second request. (2) `skip = (3 - 1) * 10 = 20`. (3) So one request can't load the entire collection and stall the server. (4) Arbitrary sort strings let a client order by any field and, with bad input, error the query. (5) Invalid regex throws, and `.*` can match everything — escape it. (6) `PUT`. (7) `200` with `{ data: [], total: 0, totalPages: 0 }` — the query succeeded, it's just empty. (8) Lists are read far more often and should stay small; one post is read intentionally, so it can carry the full body.

---

## 7 · Practice (35–45 min)

Build the Blog Post API in `class22/`:

1. `Post` schema exactly as in § 2, with `author` pointing at `User`.
2. Five endpoints + the paginated list with `status`, `tag`, `author`, `search`, and `sort`.
3. Seed 12 posts across 2 authors and 3 tags (a `seed.js` you can run twice safely).
4. Test the envelope: `?page=2&limit=5` → 5 items, `page: 2`, `totalPages: 3`.
5. Test `?limit=999999` → still capped at 100. `?search=(` → `200`, not a crash.
6. Stretch: `?status=published` and confirm drafts never appear.

```bash
git add . && git commit -m "Day 22: paginated Blog Post CRUD API"
```

**Next — Day 23.** Every `400` in this API is hand-written. Tomorrow: one error shape, custom error classes,
`asyncHandler`, and Mongoose errors mapped to the right status code.
