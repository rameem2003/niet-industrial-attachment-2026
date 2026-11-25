# Day 13 — React Mini Project I: Product Listing UI

**Session length:** ~2.5–3 hours
**Goal of today:** Stop building toy counters and start building an **app**. One product catalogue, split across real files: `pages/` hold screens, `components/` hold pieces, and a **mock API** (dummy JSON behind a fake delay) feeds the UI. By the end: a searchable, filterable, sortable product grid — the front half of the mini-project you finish and deploy tomorrow.

> **What changed since Day 12.** Days 7–12 each taught one tool in isolation, usually in one file. Today the
> tools cooperate: state (Day 8) drives filters, `.map` (Day 8) renders cards, `useEffect`/`useFetch` (Day 10) loads data,
> `useMemo` (Day 9 extra) keeps filtering cheap. The new skill is **structure** — knowing which file a piece belongs in.
>
> **How this connects forward.** Day 14 adds a details route and a cart to *this exact app*, then deploys it.
> Day 16's Express API replaces today's mock module without touching the components — that's the point of the
> `api/` layer. And the "derived, never stored" filter rule returns on every dashboard you'll ever build.

---

## 1 · The one idea — derive the view, don't store it

A product page looks like it has four states: the product list, the search text, the chosen category, the sort
order. Beginners store all four:

```jsx
const [products, setProducts] = useState(ALL_PRODUCTS);
const [search, setSearch] = useState("");
const [category, setCategory] = useState("all");
// ❌ and then they try to keep a fifth one in sync:
const [visible, setVisible] = useState(ALL_PRODUCTS);
```

That fifth state is the bug factory: change search but forget to recompute `visible` → stale screen. Today's rule:

> **Store the inputs. Compute the output during render.**

```text
stored (useState):     products, search, category, sort
                          │
                          ▼
computed every render:  visible = products
                          .filter(matches search)
                          .filter(matches category)
                          .sort(by sort order)          ← never in state
```

The filtered list is not a fact about the world — it's a *function of* the inputs. React re-renders when an
input changes, so the function simply runs again. No sync code, nothing to forget.

| Store it | Compute it |
| --- | --- |
| what the user chose (search text, category, sort) | the resulting list |
| what the server sent (all products) | the count, the total price, "no results" |
| anything you'd otherwise have to keep in sync | everything else |

---

## 2 · Project structure — `pages/` vs `components/`

Same app, organised so tomorrow's additions have a home:

```text
product-app/
  src/
    api/
      products.js          ← the "backend": list + fetch with a fake delay
    data/
      products.json        ← dummy JSON (Day 8's arrays, now a real file)
    components/
      ProductCard.jsx      ← one card — presentational, reusable
      SearchBar.jsx        ← input + clear button
      CategoryFilter.jsx   ← the category pills/select
      SortSelect.jsx       ← price sort dropdown
    pages/
      Products.jsx         ← the screen: owns state, composes the pieces
    App.jsx
    main.jsx
```

| Folder | Holds | Test |
| --- | --- | --- |
| `pages/` | a **screen** — owns state, loads data, lays out components | "does this correspond to a URL?" → page |
| `components/` | a **piece** — takes props, renders UI | "could two pages use this?" → component |
| `api/` | data fetching — the only place that knows *where* data comes from | "if the backend changes, what edits?" → only here |
| `data/` | static/mock content | — |

Two habits that keep this honest:

- **Pages own state; components receive props.** `ProductCard` has no `useState` — hand it a product, it draws one card. Move state down only when a piece genuinely owns it (e.g. a dropdown's open/closed).
- **One default export per component file, named after the file.** `ProductCard.jsx` → `export default function ProductCard`. Grep-ability is a real feature.

---

## 3 · Dummy JSON as a mock API

The data file is plain JSON — exactly what a real API would return:

```json
[
  { "id": 1, "name": "Mechanical keyboard", "price": 85, "category": "gear", "emoji": "⌨️" },
  { "id": 2, "name": "USB-C hub", "price": 40, "category": "gear", "emoji": "🔌" },
  { "id": 3, "name": "Monitor arm", "price": 55, "category": "desk", "emoji": "🖥️" },
  { "id": 4, "name": "Desk mat", "price": 25, "category": "desk", "emoji": "🟫" }
]
```

Make it *behave* like an API — async, with latency — so the loading state you build today is the one you keep
tomorrow when the URL is real:

```jsx
// src/api/products.js
import products from "../data/products.json";

const DELAY = 400; // ms — pretend network

export function fetchProducts() {
  return new Promise((resolve) => {
    setTimeout(() => resolve(products), DELAY);
  });
}

// tomorrow, swapping to a real backend is THIS file only:
// export const fetchProducts = () => fetch(`${import.meta.env.VITE_API_URL}/products`).then(r => r.json());
```

Consume it with Day 10's three states — loading, success, error (error can't happen with a local file yet; the
shape is what matters):

```jsx
// inside pages/Products.jsx
const [products, setProducts] = useState([]);
const [status, setStatus] = useState("loading"); // loading | success | error

useEffect(() => {
  let ignore = false;
  fetchProducts()
    .then((data) => {
      if (!ignore) {
        setProducts(data);
        setStatus("success");
      }
    })
    .catch(() => !ignore && setStatus("error"));
  return () => { ignore = true; };
}, []);
```

Why not just `import products` directly in the page? You *can* — but then tomorrow's "switch to the real API"
touches the page, and the loading UI has nowhere to live. The mock module buys you the real architecture for
free. (`products.json` imports work out of the box in Vite.)

| Status | Screen shows |
| --- | --- |
| `loading` | skeletons or "Loading products…" |
| `success` + results | the grid |
| `success` + zero results | "No products match" + a **Clear filters** button |
| `error` | "Couldn't load products" + Retry |

That third row is the one everyone forgets. **Empty is not an error** — a filter that matches nothing is a
normal, expected state, and it needs its own message and escape hatch.

---

## 4 · `ProductCard` — presentational and reusable

```jsx
// src/components/ProductCard.jsx
export default function ProductCard({ product }) {
  const { name, price, category, emoji } = product;

  return (
    <article className="rounded-xl border p-4 shadow-sm hover:shadow-md transition">
      <div className="text-4xl" aria-hidden="true">{emoji}</div>
      <h3 className="mt-2 font-semibold">{name}</h3>
      <p className="text-sm text-slate-500 capitalize">{category}</p>
      <p className="mt-1 font-bold">${price.toFixed(2)}</p>
      <button type="button" className="mt-3 w-full rounded-lg bg-slate-900 px-3 py-2 text-white">
        Add to cart
      </button>
    </article>
  );
}
```

And the grid that renders it (Day 8's `.map` + `key`, Day 6's grid classes):

```jsx
<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
  {visible.map((p) => (
    <ProductCard key={p.id} product={p} />
  ))}
</div>
```

Notes worth internalising now:

- **`key={p.id}`, not the index.** Index keys break once the list filters/sorts — React reuses the wrong DOM node (Day 8 § 5).
- **The card receives, it doesn't fetch.** Tomorrow it becomes a `Link` to `/product/:id`, and the button becomes
  a real cart action — both changes stay inside these two files.
- `price.toFixed(2)` — money is displayed with 2 decimals; the number stays a number in data.

---

## 5 · Search + category filter — the derived pipeline

`pages/Products.jsx` owns the inputs; everything else is computed:

```jsx
const [search, setSearch] = useState("");
const [category, setCategory] = useState("all");
const [sort, setSort] = useState("default");

// options derived from data — never a hardcoded second list
const categories = ["all", ...new Set(products.map((p) => p.category))];

const visible = useMemo(() => {
  const q = search.trim().toLowerCase();

  const filtered = products.filter((p) => {
    const matchesSearch = p.name.toLowerCase().includes(q);
    const matchesCategory = category === "all" || p.category === category;
    return matchesSearch && matchesCategory;
  });

  if (sort === "price-asc") return [...filtered].sort((a, b) => a.price - b.price);
  if (sort === "price-desc") return [...filtered].sort((a, b) => b.price - a.price);
  return filtered;
}, [products, search, category, sort]);
```

The pieces, in the order they matter:

1. **Controlled input** (Day 9): `value={search}` + `onChange` → state. Typing re-renders; the filter reruns. There is no "search button".
2. **Normalise once**: `trim().toLowerCase()` on the query, `.toLowerCase()` on the name. Case and stray spaces shouldn't matter.
3. **AND the conditions** in one `filter` — search AND category. Chaining two `.filter()` calls also works and is often more readable.
4. **Derive the category list** with `new Set(...)` — add a product with a new category tomorrow, the filter updates itself. A hardcoded `<option>` list drifts from the data.
5. **`useMemo`** (Day 9 extra) keys on all four inputs — recompute only when something *actually* changed. Optional at 12 products; correct habit at 1,200.

And the "results" line that makes the state legible:

```jsx
<p className="text-sm text-slate-500">
  Showing {visible.length} of {products.length} products
</p>
```

`visible.length === 0` → swap the grid for the empty state from § 3. Clear filters is just
`setSearch(""); setCategory("all");` — two setters, because those are the only two things stored.

---

## 6 · Sort by price — and the mutation trap

`sort` mutates the array it's called on. This is the single most common bug in today's practice:

```jsx
// ❌ sorts the SOURCE array in place — and returns the same reference,
//    so React may not even re-render. Products are now permanently reordered.
const sorted = products.sort((a, b) => a.price - b.price);

// ✅ copy first, then sort the copy
const sorted = [...products].sort((a, b) => a.price - b.price);
```

Comparators in one table, because they're easy to invert by accident:

| Goal | Comparator | Reads as |
| --- | --- | --- |
| cheapest first | `(a, b) => a.price - b.price` | negative → `a` first |
| most expensive first | `(a, b) => b.price - a.price` | reversed |

General rule: **`a` first means the comparator is negative when `a` should come first.** For strings:
`a.name.localeCompare(b.name)`. Also, `.sort()` without a comparator compares *strings* — `[10, 9, 100].sort()`
gives `[10, 100, 9]`.

`setSort` values map to a `<select>` (Day 9 controlled form):

```jsx
<select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort products">
  <option value="default">Featured</option>
  <option value="price-asc">Price: low → high</option>
  <option value="price-desc">Price: high → low</option>
</select>
```

One sort, one state value, one branch in the `useMemo`. No separate sorted arrays floating around.

---

## 7 · Practice — build the Product Listing page

**Time:** 90–120 min · **Deliverable:** `product-app` repo with a working catalogue screen, pushed via PR.
This is the base of tomorrow's project, so keep the folder structure from § 2.

```bash
npm create vite@latest product-app -- --template react
cd product-app
npm install
npm run dev
git switch -c feature/product-listing
```

### Task A — data + structure (25 min)

1. `src/data/products.json` — at least **10 products**, each `{ id, name, price, category, emoji }`, 3+ categories.
2. `src/api/products.js` — `fetchProducts()` from § 3 (promise + `setTimeout`).
3. `src/pages/Products.jsx` — load with the loading/success/error effect; render the loading text, an error
   text, and the raw count of products. No styling yet — prove the data flows.

### Task B — cards + search (30 min)

1. `src/components/ProductCard.jsx` (§ 4) and the grid in `Products.jsx` — `key={p.id}`, responsive columns.
2. `src/components/SearchBar.jsx` — a controlled input with a placeholder like "Search products…" and a
   **Clear** button (`setSearch("")`).
3. Wire search: filtering is case-insensitive and trims whitespace; the grid + "Showing X of Y" update live.

### Task C — category + sort + empty state (35 min)

1. `CategoryFilter.jsx` — buttons or a `<select>` built from `new Set` categories (§ 5), with an "All" option.
2. `SortSelect.jsx` — the three-option price sort (§ 6); **copy before sorting**.
3. Combine search AND category AND sort in one `useMemo` (§ 5).
4. Empty state: when `visible.length === 0`, show "No products match your filters" + a Clear-filters button.
5. Check the four states by hand: initial **loading**, normal grid, a no-match search (e.g. `zzz`), and a
   category with items. Then confirm the count line matches what you see.

**Stretch (10–15 min):** show the *active* category button in a different style; add a "clear all" that also
resets sort; keyboard-test the whole flow with no mouse.

```bash
git add .
git commit -m "Product data and mock API module"
git commit -m "ProductCard and responsive grid"
git commit -m "Search with clear button"
git commit -m "Category filter, price sort, empty state"
git push -u origin feature/product-listing   # → PR → self-review → merge
```

---

## 8 · Cheat sheet

```jsx
// structure
src/api/products.js      → fetchProducts() — the only data-source-aware file
src/data/products.json   → the mock backend payload
src/pages/Products.jsx   → owns state, composes components
src/components/*.jsx     → props in, UI out

// state = inputs only
const [products, setProducts] = useState([]);
const [search, setSearch] = useState("");
const [category, setCategory] = useState("all");
const [sort, setSort] = useState("default");

// derived view (never stored)
const categories = ["all", ...new Set(products.map((p) => p.category))];
const visible = useMemo(() => {
  const q = search.trim().toLowerCase();
  const rows = products.filter(
    (p) =>
      p.name.toLowerCase().includes(q) &&
      (category === "all" || p.category === category)
  );
  if (sort === "price-asc") return [...rows].sort((a, b) => a.price - b.price);
  if (sort === "price-desc") return [...rows].sort((a, b) => b.price - a.price);
  return rows;
}, [products, search, category, sort]);

// render
{status === "loading" && <p>Loading…</p>}
{status === "error" && <p>Couldn't load products.</p>}
{status === "success" && visible.length === 0 && <EmptyState onClear={…} />}
{visible.map((p) => <ProductCard key={p.id} product={p} />)}
```

| Symptom | Cause | Fix |
| --- | --- | --- |
| grid doesn't change when typing | input not controlled | add `value` + `onChange` |
| list order changes after sorting a filter | `products.sort(...)` mutated | `[...rows].sort(...)` |
| categories don't include a new product's category | hardcoded options | derive with `new Set` |
| blank screen instead of a message | no empty state | `visible.length === 0` branch |
| search only matches exact case | no normalising | `.trim().toLowerCase()` both sides |

---

## 9 · Quick self-check

1. Which four values are *stored* state on the Products page, and which big one is computed?
2. Why is a stored `visible` list a bug waiting to happen?
3. What's the test for "page vs component"?
4. Why put `fetchProducts()` in `api/` instead of importing JSON straight into the page?
5. What are the four screen states, and which one is not an error?
6. Why `key={p.id}` and not `key={index}` once filtering and sorting exist?
7. `search.trim().toLowerCase()` — why both operations, and on which side(s)?
8. Why derive categories from products instead of writing `<option>`s by hand?
9. What does `.sort()` do to the array it's called on, and what's the safe pattern?
10. `(a, b) => b.price - a.price` — which end of the price range comes first?
11. What does `useMemo` key on here, and what would break if `search` were missing from the deps?
12. "Showing 6 of 12 products" — where do those two numbers come from?

> Answers: (1) Stored: `products` (from the API), `search`, `category`, `sort`; computed: the visible list (plus counts). (2) You must remember to recompute it on every input change — forget one path and the screen silently lies; deriving makes that impossible. (3) If it maps to a URL/screen it's a page; if it takes props and could appear in two places it's a component. (4) The page shouldn't know where data comes from — swapping mock → real backend is one file, and the loading/error UI has a natural home. (5) loading, success-with-results, success-with-zero-results (empty — normal), error. (6) Filtering/sorting reorders and removes items; index keys make React reuse the wrong nodes (wrong card contents, lost input focus). (7) `trim` drops accidental spaces, `toLowerCase` makes matching case-insensitive — apply to the query and to the field being searched. (8) The data is the source of truth; a hand-written list drifts the moment a product with a new category is added. (9) It sorts in place and returns the same reference; copy first — `[...rows].sort(...)`. (10) Most expensive first — the comparator is negative when `b` should come first. (11) It keys on `products`, `search`, `category`, `sort`; omit `search` and the memo returns a stale list after typing. (12) `visible.length` and `products.length` — one computed, one from the API.

**Tomorrow — Day 14:** React Mini Project II. Today's cards become links to `/product/:id`, the "Add to cart"
button gets a real `CartContext` (Day 12) behind it, and the whole thing ships: `npm run build`, Vercel/Netlify,
env vars, and a README that makes the repo presentable.
