# Day 19 — MongoDB Basics

**Session length:** ~2.5–3 hours
**Goal of today:** Move the notes out of an array and into a real database. Create a free Atlas cluster,
understand documents vs tables, and run CRUD by hand in Compass and `mongosh` — no Mongoose yet.

> **What changed since Day 18.** `const notes = []` lives and dies with the Node process: restart the server,
> lose the data. Files work (Day 15) but don't scale to concurrent users. Today the data lives outside your app.
>
> **How this connects forward.** Tomorrow Mongoose writes these same queries from Express. Days 21–24 add
> validation, relationships and pagination on top of this cluster.

---

## 1 · SQL vs NoSQL

| | SQL (PostgreSQL, MySQL) | MongoDB |
| --- | --- | --- |
| Unit | row in a **table** | **document** in a **collection** |
| Shape | fixed columns, migrations | flexible fields per document |
| Query | `SELECT … WHERE …` | `db.notes.find({ done: false })` |
| Relationships | `JOIN` on foreign keys | embed or reference (`ObjectId`) — Day 21 |
| Schema | enforced by the database | enforced by your app (Mongoose on Day 20) |
| Scales by | bigger machine | sharding across machines |

**When Mongo fits:** flexible/evolving shapes, nested data (a post with its comments), fast iteration, JS
everywhere. **When SQL fits:** money, strict relations, complex reports. Both are fine — know why you picked one.

---

## 2 · Atlas setup in five steps

1. Sign in at [cloud.mongodb.com](https://cloud.mongodb.com) → **Create** a free **M0** cluster.
2. **Database Access** → add a user (username + password). This is *not* your Atlas login.
3. **Network Access** → add IP `0.0.0.0/0` for the course (anywhere). Tighten it before production.
4. **Connect → Drivers** → copy the connection string:

```text
mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/notesdb?retryWrites=true&w=majority
```

5. Replace `<user>`/`<password>`, keep `notesdb` as the database name. Store the string in `.env`:

```text
MONGO_URI=mongodb+srv://student:secret@cluster0.xxxxx.mongodb.net/notesdb
```

`.env` goes in `.gitignore`. **A leaked connection string is a leaked database.**

---

## 3 · Documents, collections, BSON

```js
// one document in the "notes" collection
{
  _id: ObjectId("6752f1c2a1b2c3d4e5f60718"), // MongoDB creates this if you don't
  title: "Buy milk",
  done: false,
  tags: ["shopping", "urgent"],
  meta: { pinned: true },
  createdAt: new Date("2026-12-06T09:00:00Z")
}
```

| JSON | BSON (what Mongo stores) |
| --- | --- |
| `number` only | `int32`, `int64`, `double`, `decimal128` |
| date = string | real `Date` type |
| no id type | `ObjectId` (12-byte, sortable by creation time) |
| no binary | `BinData`, `Timestamp` |

You write JSON-looking objects; drivers convert. That's why `new Date()` and `ObjectId(...)` appear in code.

---

## 4 · CRUD by hand

### Compass (GUI)

1. **Add My Own Data** → database `notesdb`, collection `notes`.
2. **Insert Document** → paste a document → Insert.
3. **Filter bar** → `{ "done": false }` → Find.
4. **Edit** a field inline → Update.
5. **Delete** a document with the trash icon.

### `mongosh` (shell)

```js
use notesdb

db.notes.insertOne({ title: "Buy milk", done: false, tags: ["shopping"], createdAt: new Date() })
db.notes.insertMany([{ title: "Walk" }, { title: "Read" }])

db.notes.find()                        // all
db.notes.find({ done: false })         // filter
db.notes.find({}, { title: 1, done: 1 }) // projection: only these fields
db.notes.findOne({ _id: ObjectId("…") })

db.notes.updateOne({ title: "Walk" }, { $set: { done: true } })
db.notes.updateMany({ done: false }, { $set: { done: true } })
db.notes.deleteOne({ title: "Read" })
db.notes.countDocuments({ done: true })
```

`$set` changes fields; without an operator (`{ title: "Walk" }`) the whole document is **replaced**.

### Read the result object

```js
{ acknowledged: true, insertedId: ObjectId("…") }
{ acknowledged: true, matchedCount: 1, modifiedCount: 1 }
{ acknowledged: true, deletedCount: 1 }
```

`matchedCount: 0` means "no such document" — that's your future `404`.

---

## 5 · Habits that save a project

- **One collection per resource**, plural lowercase: `notes`, `users`.
- **`_id` is yours to use** — `Note.findById(id)` on Day 20.
- **Always filter on update/delete.** `deleteOne({})` deletes the first document; `deleteMany({})` deletes all.
- **Dates in the DB, formatted in the UI.** Store `Date`, not `"06-12-2026"`.
- **Index what you filter on** once data grows — later, not today.
- **Free tier sleeps** after inactivity: the first request after a break is slow, not broken.

---

## 6 · Quick self-check

1. Document vs collection vs database — one sentence each.
2. What is `_id`, and who creates it?
3. Why `new Date()` instead of a date string?
4. `$set` vs replacing the document — how do you tell them apart in `updateOne`?
5. `matchedCount: 0` — what happened, and which HTTP status will that become?
6. Why not commit `MONGO_URI` to GitHub?
7. Where would you look if Atlas says "connection timed out"?
8. When is SQL the better choice?

> Answers: (1) A document is one JSON-like record; a collection is a group of documents; a database holds collections. (2) The unique primary key, auto-created by MongoDB as an `ObjectId` when you insert without one. (3) A string sorts alphabetically and can't be compared as time; the `Date` type is a real timestamp. (4) `$set: { field: value }` updates those fields; a plain object replaces the entire document. (5) Nothing matched the filter — it becomes a `404` in the API. (6) Anyone with it can read and write the whole database. (7) Network Access (IP allowlist) first, then the username/password, then the cluster waking up. (8) When data has strict relationships or money/transactions matter, or reporting queries are the main job.

---

## 7 · Practice (25–35 min)

1. Create the M0 cluster, user, and network rule. Copy the connection string into `.env`.
2. In Compass, create `notesdb.notes` and insert three notes with different shapes (one with `tags`, one
   without, one with `done: true`).
3. In `mongosh`: filter `{ done: false }`, project only `title`, `$set` one note to done, delete one note.
4. Insert a note **without** `_id` and one with your own string `_id` — note the difference.
5. Break it on purpose: `db.notes.findOne({ _id: "not-an-id" })` → read the error. That error returns on Day 20.

```bash
git add . && git commit -m "Day 19: MongoDB Atlas + Compass/mongosh CRUD"
```

**Next — Day 20.** Stop typing queries by hand: Mongoose connects Express to this cluster, adds a schema, and
gives you `Note.find()` / `Note.create()` / `findByIdAndUpdate()`.
