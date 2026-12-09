# Day 21 — Mongoose Validation & Relationships

**Session length:** ~2.5–3 hours
**Goal of today:** Make the schema *enforce* something (`required`, `min`, `enum`, custom checks), then link
collections: a `Note` points at a `User` through `author`, and `populate()` turns that id into a real object.

> **What changed since Day 20.** Every note had `author: ObjectId` — a dangling id nobody could read. Today the
> id becomes a relationship, and a bad document can no longer reach MongoDB.
>
> **How this connects forward.** Day 22 builds the Blog API on exactly this: `title`, `content`, `author`, `tags`.
> Day 23 turns the validation errors you see today into clean `400` responses.

---

## 1 · The one idea — schema rules run *before* the write

```text
request → controller → Note.create() → mongoose validates → MongoDB
                                            │
                                            └─ ValidationError → nothing written
```

Two different things people confuse:

| | Validates the value? | Runs when | On failure |
| --- | --- | --- | --- |
| `required`, `min`, `enum`, `validate` | ✅ | before the write | `ValidationError` |
| `unique: true` | ❌ — it builds an **index** | inside MongoDB | `E11000` duplicate key |

`unique` is a promise from the database, not a check in your code. That's why duplicates still surface as a
Mongo error — Day 23 maps it to `409`.

---

## 2 · Built-in validators

```js
const noteSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, "title is required"], trim: true, maxlength: 120 },
    body: { type: String, default: "" },
    priority: { type: Number, min: 0, max: 5, default: 2 },
    status: { type: String, enum: ["todo", "doing", "done"], default: "todo" },
    tags: [String],
  },
  { timestamps: true }
);
```

| Rule | For | Note |
| --- | --- | --- |
| `required: true` | any type | `required` on a Number rejects `0`? No — but `""` fails |
| `min` / `max` | Number, Date | **length** uses `minlength` / `maxlength` |
| `enum: [...]` | String | anything else → error |
| `match: /regex/` | String | e.g. email |
| `trim`, `lowercase`, `uppercase` | String | transform before validation |
| `default` | any | applied on `create`, not on "missing field" reads |

`required` needs the option form for a custom message: `required: [true, "title is required"]`.

---

## 3 · Custom validators

```js
{
  title: {
    type: String,
    required: true,
    validate: {
      validator: (v) => !v.startsWith(" "),      // no leading space (trim already helps)
      message: "title must not start with a space",
    },
  },
  dueAt: {
    type: Date,
    validate: (v) => v === undefined || v > new Date(), // must be in the future
  },
}
```

Read the error properly — one error per bad field:

```js
if (err.name === "ValidationError") {
  const messages = Object.values(err.errors).map((e) => e.message);
  console.log(messages); // ["title is required", "priority must be at most 5"]
}
```

`await note.validate()` runs the rules without saving — handy for a dry run.

---

## 4 · Embed or reference?

| | Embed (nested object/array) | Reference (`ObjectId` + `ref`) |
| --- | --- | --- |
| Shape | data lives **inside** the parent | id only; the rest lives elsewhere |
| Read one note + its comments | one query | two queries (or `populate`) |
| Reuse the same author on 500 notes | duplicated data | one id, one source of truth |
| Update the author's name | update every copy | update once |
| Grows without limit | ❌ document size cap (~16 MB) | ✅ |

Rule of thumb: **embed what belongs to one parent and is bounded** (address, settings, a few comments);
**reference what is shared or unbounded** (users, authors, tags that exist on their own).

---

## 5 · The relationship in code

```js
// models/User.js
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,          // an index — duplicate = E11000, not ValidationError
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, "invalid email"],
    },
    role: { type: String, enum: ["user", "admin"], default: "user" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
```

```js
// models/Note.js — the "many" side stores the id
author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
```

```js
// create with a real user id
const user = await User.findById(req.body.author);
if (!user) return res.status(400).json({ error: "author does not exist" });
await Note.create({ title: req.body.title, author: user._id });
```

```js
// read with the author expanded
const notes = await Note.find()
  .populate("author", "name email")   // second arg = fields to include
  .sort({ createdAt: -1 });

// note.author → { _id, name, email }   instead of ObjectId("…")
```

| Without `populate` | With `populate` |
| --- | --- |
| `author: ObjectId("6752…")` | `author: { _id, name, email }` |
| client must call a second endpoint | one response is enough |
| 1 query | 1 + 1 extra query behind the scenes |

`populate("author")` on a note whose user was deleted returns `author: null` — handle it in the client
("Unknown user") instead of crashing.

---

## 6 · Timestamps and virtuals

```js
{ timestamps: true } // createdAt, updatedAt — automatic, never set by hand
```

A **virtual** is a computed field that is not stored:

```js
// on User
userSchema.virtual("noteCount", {
  ref: "Note",
  localField: "_id",
  foreignField: "author",
  count: true,
});

const user = await User.findById(id).populate("noteCount"); // user.noteCount = 7
```

Virtuals don't appear in JSON unless you allow it:

```js
{ toJSON: { virtuals: true }, toObject: { virtuals: true } }
```

---

## 7 · Quick self-check

1. `unique: true` — does it stop the write before it reaches MongoDB?
2. Which rule limits a string's length: `min` or `minlength`?
3. Note has 500 comments that keep growing — embed or reference?
4. What does `populate("author", "name email")` actually do?
5. What is `note.author` when the referenced user was deleted?
6. Which error name means "a required field was missing"?
7. Why doesn't a virtual show up in `res.json(user)` by default?
8. Where does the `ObjectId` live — on the user or on the note?

> Answers: (1) No — it creates a unique index, so the duplicate is rejected by MongoDB as `E11000`. (2) `minlength` (strings); `min` is for numbers and dates. (3) Reference — unbounded arrays hit the document size limit and are slow to update. (4) It fetches the referenced documents and replaces the ids with the selected fields; one extra query. (5) `null` — the id points at nothing. (6) `ValidationError`. (7) It isn't stored; you must enable `toJSON: { virtuals: true }`. (8) On the note (`author: ObjectId`), because one user has many notes.

---

## 8 · Practice (30–40 min)

1. Add `User` with `name`, `email` (unique + regex), `role` enum, timestamps.
2. Add `author` to `Note` as `ObjectId` + `ref`, `required: true`.
3. Create two users, then notes for each; `GET /api/notes` with `.populate("author", "name email")`.
4. Try `POST /api/notes` with no title → read the `ValidationError` in the terminal, note the exact shape.
5. Try a duplicate email on `User.create` → confirm `E11000` (it is **not** a `ValidationError`).
6. Stretch: add the `noteCount` virtual on User and populate it in `GET /api/users/:id`.

```bash
git add . && git commit -m "Day 21: schema validation + User/Note relationship"
```

**Next — Day 22.** A real resource with real listing needs: Blog Posts with tags, filters, sorting, and
pagination that doesn't return 10 000 rows at once.
