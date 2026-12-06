# Day 20 — Mongoose ODM

**Session length:** ~2.5–3 hours
**Goal of today:** Connect Express to the Atlas cluster, describe a note with a **schema**, and replace the
in-memory array with `Note.create` / `find` / `findById` / `findByIdAndUpdate` / `findByIdAndDelete`.

> **What changed since Day 19.** Yesterday you typed queries in `mongosh`. Today the server runs them. Also:
> MongoDB accepts *any* document shape; a schema is the app saying "a note always has a title".
>
> **How this connects forward.** Day 21 adds validation, relationships and `populate()`; Day 22 adds pagination;
> Day 23 turns Mongoose's errors into clean `400`/`404` responses.

---

## 1 · The one idea — schema + model = a typed collection

```text
Mongoose schema  →  model  →  collection
{ title: String }   Note      notes
```

- **Schema** — the shape and rules for one document.
- **Model** — the JS object you call methods on; it maps to one collection.
- **ODM** — Object Document Mapper: `Note.find()` instead of `db.collection("notes").find()`.

Mongoose does **not** make Mongo schemaless-then-suddenly-SQL; it validates in Node before the write.

---

## 2 · Install and connect

```bash
npm i mongoose dotenv
```

```js
// db.js
require("dotenv").config();
const mongoose = require("mongoose");

async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB connected");
  } catch (err) {
    console.error("DB connection failed:", err.message);
    process.exit(1); // no DB, no API
  }
}

module.exports = connectDB;
```

```js
// index.js
const express = require("express");
const connectDB = require("./db");

const app = express();
app.use(express.json());

connectDB().then(() => {
  app.listen(3000, () => console.log("http://localhost:3000"));
});
```

`.env` holds `MONGO_URI` and stays out of git. Log the **message**, never the URI.

---

## 3 · Schema and model

```js
// models/Note.js
const mongoose = require("mongoose");

const noteSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, default: "" },
    done: { type: Boolean, default: false },
    tags: [String],
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // Day 21
  },
  { timestamps: true } // createdAt + updatedAt, automatic
);

module.exports = mongoose.model("Note", noteSchema);
```

| Need | Write |
| --- | --- |
| required text | `{ type: String, required: true }` |
| number range | `{ type: Number, min: 0, max: 150 }` |
| fixed choices | `{ type: String, enum: ["todo", "doing", "done"] }` |
| default | `{ type: Boolean, default: false }` |
| list of strings | `[String]` |
| reference | `{ type: ObjectId, ref: "User" }` |

`mongoose.model("Note", …)` creates/uses the collection **`notes`** — singular model, plural collection.

---

## 4 · The five methods you need

```js
const Note = require("../models/Note");

await Note.find({ done: false }).sort({ createdAt: -1 });        // list
await Note.findById(req.params.id);                              // one, or null
await Note.create({ title: "Buy milk" });                        // insert
await Note.findByIdAndUpdate(id, { done: true }, { new: true, runValidators: true });
await Note.findByIdAndDelete(id);                                // the removed doc, or null
```

| Method | Returns | Gotcha |
| --- | --- | --- |
| `find(filter)` | array (empty if none) | not an error when empty |
| `findById(id)` | document or `null` | `null` → your `404` |
| `create(obj)` | the new document | schema defaults + `required` apply here |
| `findByIdAndUpdate(id, update, opts)` | **old** document unless `new: true` | add `runValidators: true` |
| `findByIdAndDelete(id)` | removed doc or `null` | `null` → `404` |

Use `findByIdAndUpdate` with an **operator-free object** to patch fields; for full PUT, validate in code first.

---

## 5 · Convert Day 17's notes API

**Before** (in-memory, `routes/notes.js`):

```js
const notes = [];
let nextId = 1;

router.get("/", (req, res) => res.json(notes));
router.post("/", (req, res) => {
  const note = { id: nextId++, title: req.body.title, done: false };
  notes.push(note);
  res.status(201).json(note);
});
```

**After** (`controllers/notes.js` + model):

```js
const Note = require("../models/Note");

exports.list = async (req, res, next) => {
  try {
    const notes = await Note.find().sort({ createdAt: -1 });
    res.json(notes);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const note = await Note.findById(req.params.id);
    if (!note) return res.status(404).json({ error: "Note not found" });
    res.json(note);
  } catch (err) { next(err); }   // bad id → CastError → 500 for now (Day 23: 400)
};

exports.create = async (req, res, next) => {
  try {
    const note = await Note.create({ title: req.body.title, body: req.body.body });
    res.status(201).json(note);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const note = await Note.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!note) return res.status(404).json({ error: "Note not found" });
    res.json(note);
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const note = await Note.findByIdAndDelete(req.params.id);
    if (!note) return res.status(404).json({ error: "Note not found" });
    res.sendStatus(204);
  } catch (err) { next(err); }
};
```

```js
// routes/notes.js — unchanged URLs, only the handlers move
const router = require("express").Router();
const c = require("../controllers/notes");

router.get("/", c.list);
router.get("/:id", c.getOne);
router.post("/", c.create);
router.patch("/:id", c.update);
router.delete("/:id", c.remove);

module.exports = router;
```

The URLs, methods and status codes are **identical** to Day 18 — that's the contract paying off.

---

## 6 · Errors you will meet today

| Error | Cause | Today | Day 23 |
| --- | --- | --- | --- |
| `ValidationError` | missing `required` field | `500` | `400` + field messages |
| `CastError` | `/api/notes/abc` — not an ObjectId | `500` | `400` |
| duplicate key `11000` | unique index violated | `500` | `409` |
| `MongooseError: buffering timed out` | never connected / wrong URI | start `connectDB` before `listen` | same |

Log `err.message`; the client still gets the generic `{ "error": "Something went wrong" }`.

---

## 7 · Quick self-check

1. Schema, model, collection — what maps to what?
2. Which collection does `mongoose.model("Note", schema)` use?
3. `Note.find()` returns `[]` — is that an error?
4. Why does `findByIdAndUpdate` need `{ new: true }`?
5. `Note.findById("abc")` — which error, and why isn't it a `404`?
6. What does `{ timestamps: true }` add?
7. Why call `connectDB()` before `app.listen`?
8. Where does the `MONGO_URI` live, and why not in `index.js`?

> Answers: (1) Schema = shape + rules; model = the class you call methods on; collection = the documents in Mongo (plural of the model). (2) `notes`. (3) No — the query succeeded and found nothing; the API answers `200 []`. (4) Without it Mongoose returns the document **before** the update, so the response would show stale values. (5) `CastError`, because `"abc"` isn't a valid ObjectId — it never reached the database, so it's a malformed input (`400`), not a missing document (`404`). (6) `createdAt` and `updatedAt` `Date` fields, maintained automatically. (7) So the server doesn't accept requests it can't serve; a failed connection exits instead of silently 500-ing. (8) In `.env`, loaded by `dotenv` — so the secret never enters git or the source.

---

## 8 · Practice (30–40 min)

Convert the Day 17–18 notes API to MongoDB:

1. `models/Note.js` with `title` (required), `body` (default `""`), `done` (default `false`), `timestamps`.
2. `db.js` + `.env`; confirm "MongoDB connected" before the port opens.
3. Move the five handlers into `controllers/notes.js`; keep routes and URLs untouched.
4. Test: create three notes, restart the server, list them — they're still there and in Atlas Compass.
5. Try `GET /api/notes/abc` and read the `CastError` in your terminal. Write down why that should be `400`.
6. Stretch: `GET /api/notes?done=true` — pass the query into `Note.find({ done: true })`.

```bash
git add . && git commit -m "Day 20: notes API on MongoDB via Mongoose"
```

**Next — Day 21.** Real rules and real relationships: `required`/`enum`/custom validators, `ref` + `populate()`,
and a `User` collection the notes point at.
