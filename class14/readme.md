# Day 14 — React Mini Project II: Routing + Cart + Deploy Prep

**Session length:** ~3 hours
**Goal of today:** Turn yesterday's catalogue into a **shippable product**. Every card gets its own URL, a cart lives in Context (add / remove / change quantity), and the app goes live on the internet — built with `npm run build`, deployed from GitHub to Vercel or Netlify, with env vars configured and a README a stranger can follow.

> **What changed since Day 13.** Yesterday the app had one screen and local state. Today it has **addresses**
> (Day 11 router), **shared state** (Day 12 context), and **users who aren't you** — which is the real reason
> deployment matters: `localhost:5173` proves nothing about a link you can send someone.
>
> **How this connects forward.** This is your first portfolio piece — the URL goes on your CV. Day 15 starts
> Node.js/npm in depth, Day 16's Express API slots into today's `api/` layer, and Day 31's deployment session
> revisits these hosts with a real backend and database. Keep the repo; you'll extend it in the capstone.

---

## 1 · The one idea — three finishing skills, one app

A project feels "done" when you can demo it locally. It *is* done when:

| Question a stranger asks | What answers it | Today's section |
| --- | --- | --- |
| "Can I send someone a link to one product?" | a route per product — `/product/:id` | § 2 |
| "Does my cart survive moving between pages?" | shared state — `CartContext` | § 3–4 |
| "Can I open it without installing anything?" | a deployed build — Vercel/Netlify | § 5–6 |

All three are the same underlying lesson: **the app must work for someone who isn't sitting at your machine.**
Routes make screens shareable, context makes state survive navigation, deployment makes the whole thing reachable.

```text
Day 13                         Day 14
one screen                     /  /product/:id  /cart
local useState          →      CartContext (shared, persists across routes)
npm run dev             →      npm run build → dist/ → live URL
```

---

## 2 · A details page per product

### Routes

```jsx
// App.jsx
import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import Products from "./pages/Products.jsx";
import ProductDetails from "./pages/ProductDetails.jsx";
import Cart from "./pages/Cart.jsx";
import NotFound from "./pages/NotFound.jsx";

<Routes>
  <Route path="/" element={<Layout />}>
    <Route index element={<Products />} />
    <Route path="product/:id" element={<ProductDetails />} />
    <Route path="cart" element={<Cart />} />
    <Route path="*" element={<NotFound />} />
  </Route>
</Routes>
```

`Layout` holds the navbar (logo, cart badge, theme toggle) plus `<Outlet />` — the Day 11 shape, unchanged.

### Card → link

```jsx
// ProductCard.jsx — the whole card is NOT one big Link
<article className="rounded-xl border p-4">
  <Link to={`/product/${product.id}`} className="block">
    <div className="text-4xl" aria-hidden="true">{product.emoji}</div>
    <h3 className="mt-2 font-semibold">{product.name}</h3>
  </Link>
  <p className="mt-1 font-bold">${product.price.toFixed(2)}</p>
  <button type="button" onClick={() => add(product)} className="mt-3 w-full …">
    Add to cart
  </button>
</article>
```

> **The nesting trap.** A `<button>` inside an `<a>`/`<Link>` is invalid HTML and the click usually *both*
> navigates and adds to cart. Keep interactive elements as siblings, or if the card must be fully clickable,
> call `e.preventDefault()` on the button's click before adding. Same rule for "remove" buttons inside a
> linked cart row.

### Details page

```jsx
// pages/ProductDetails.jsx
import { useParams, Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { fetchProducts } from "../api/products.js";
import { useCart } from "../context/CartContext.jsx";

export default function ProductDetails() {
  const { id } = useParams();              // STRING
  const navigate = useNavigate();
  const { add } = useCart();
  const [product, setProduct] = useState(null);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let ignore = false;
    fetchProducts()
      .then((all) => {
        if (ignore) return;
        setProduct(all.find((p) => p.id === Number(id)) ?? null);
        setStatus("success");
      })
      .catch(() => !ignore && setStatus("error"));
    return () => { ignore = true; };
  }, [id]);

  if (status === "loading") return <p>Loading…</p>;
  if (!product) {
    return (
      <section className="p-6">
        <h1 className="text-2xl font-bold">Product not found</h1>
        <Link to="/" className="underline">Back to all products</Link>
      </section>
    );
  }

  return (
    <article className="p-6">
      <div className="text-6xl" aria-hidden="true">{product.emoji}</div>
      <h1 className="mt-4 text-2xl font-bold">{product.name}</h1>
      <p className="capitalize text-slate-500">{product.category}</p>
      <p className="mt-2 text-xl font-bold">${product.price.toFixed(2)}</p>

      <div className="mt-4 flex gap-3">
        <button type="button" onClick={() => add(product)} className="btn-primary">Add to cart</button>
        <button type="button" onClick={() => navigate(-1)} className="btn-ghost">Go back</button>
      </div>
    </article>
  );
}
```

Three details that decide whether this works:

- **`Number(id)`** — `useParams` always yields strings; without the cast, `p.id === "3"` is false for numeric ids.
- **Unknown id is a real state** — `/product/999` must render "Product not found", not crash on `product.name`.
- **`[id]` in the effect deps** — navigating from `/product/1` to `/product/2` keeps the same component mounted;
  without the dep, the page shows the old product. (Day 10's dependency array, now guarding a route param.)

At this scale, fetching the whole list and finding one item is fine. A real backend would grow a
`GET /products/:id` endpoint — and only `api/products.js` would change.

---

## 3 · `CartContext` — add, remove, update quantity

Day 12's pattern, filled with shopping logic. The cart stores `{ id, name, price, qty }` per line — enough to
render and total without re-fetching products:

```jsx
// src/context/CartContext.jsx
import { createContext, useContext } from "react";
import { useLocalStorage } from "../hooks/useLocalStorage.js";

const CartContext = createContext(null);

export function CartProvider({ children }) {
  // Day 12 hook — the cart survives reloads as a bonus, one-line swap from useState
  const [items, setItems] = useLocalStorage("cart", []);

  const add = (product) =>
    setItems((prev) => {
      const existing = prev.find((i) => i.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.id === product.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [...prev, { ...product, qty: 1 }];
    });

  const remove = (id) => setItems((prev) => prev.filter((i) => i.id !== id));

  const setQty = (id, qty) =>
    setItems((prev) =>
      qty <= 0
        ? prev.filter((i) => i.id !== id)
        : prev.map((i) => (i.id === id ? { ...i, qty } : i))
    );

  // derived — computed from items, never stored (Day 8 rule)
  const count = items.reduce((n, i) => n + i.qty, 0);
  const total = items.reduce((n, i) => n + i.price * i.qty, 0);

  return (
    <CartContext.Provider value={{ items, add, remove, setQty, count, total }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
```

Four decisions worth naming:

1. **`add` checks for an existing line first** — adding the same keyboard twice means `qty: 2`, not two rows.
   The `find` + `map`/spread shapes are Day 8's update patterns, unchanged.
2. **`setQty` handles zero by removing.** The UI prevents it (the `−` button is disabled at `qty === 1`), but the
   context stays safe if anything else calls it. Clamping in the handler is cheap insurance.
3. **`count` and `total` are derived** — two reducers over `items`. Storing them means two sources of truth
   that drift the first time you forget to update one.
4. **Only ids and numbers.** The cart never stores a component, a DOM node, or a function — just serialisable data,
   which is why `useLocalStorage` works at all.

Provider placement — above the router, below nothing (it needs no router):

```jsx
// main.jsx
<StrictMode>
  <CartProvider>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </CartProvider>
</StrictMode>
```

Navbar badge — the proof that context works across routes:

```jsx
const { count } = useCart();

<Link to="/cart" className="relative">
  🛒
  {count > 0 && (
    <span className="absolute -right-2 -top-2 rounded-full bg-red-600 px-1.5 text-xs text-white">
      {count}
    </span>
  )}
</Link>
```

No props passed anywhere: `ProductCard` calls `add`, `Navbar` reads `count`, `Cart` reads `items`. Three
unrelated components, one provider.

---

## 4 · The cart page

```jsx
// pages/Cart.jsx
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext.jsx";

export default function Cart() {
  const { items, remove, setQty, total, count } = useCart();

  if (items.length === 0) {
    return (
      <section className="p-6">
        <h1 className="text-2xl font-bold">Your cart is empty</h1>
        <Link to="/" className="mt-2 inline-block underline">Browse products</Link>
      </section>
    );
  }

  return (
    <section className="p-6">
      <h1 className="text-2xl font-bold">Cart ({count} items)</h1>

      <ul className="mt-4 divide-y">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-4 py-3">
            <span className="text-2xl" aria-hidden="true">{item.emoji}</span>
            <div className="flex-1">
              <p className="font-medium">{item.name}</p>
              <p className="text-sm text-slate-500">${item.price.toFixed(2)} each</p>
            </div>

            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setQty(item.id, item.qty - 1)}
                      disabled={item.qty <= 1} aria-label={`Decrease ${item.name}`}>−</button>
              <span className="w-8 text-center">{item.qty}</span>
              <button type="button" onClick={() => setQty(item.id, item.qty + 1)}
                      aria-label={`Increase ${item.name}`}>+</button>
            </div>

            <p className="w-20 text-right font-semibold">
              ${(item.price * item.qty).toFixed(2)}
            </p>

            <button type="button" onClick={() => remove(item.id)}
                    className="text-sm text-red-600 underline">Remove</button>
          </li>
        ))}
      </ul>

      <p className="mt-4 text-right text-lg font-bold">Total: ${total.toFixed(2)}</p>
    </section>
  );
}
```

Every cart UI is these four operations, and they're all one-liners over `items`:

| Action | Call | Array shape |
| --- | --- | --- |
| add (new) | `add(product)` | spread-append, `qty: 1` |
| add (existing) | `add(product)` | `map` — increment `qty` |
| change quantity | `setQty(id, n)` | `map` — replace qty |
| remove | `remove(id)` / `setQty(id, 0)` | `filter` |

`key={item.id}` again — quantities change but identity doesn't, so React updates the row instead of rebuilding it
(and your focus on the `+` button survives).

---

## 5 · Deploy prep — build, env, SPA rewrites

### Step 1 — prove the production build locally

```bash
npm run build     # Vite → dist/ (minified HTML/CSS/JS)
npm run preview   # serves dist/ at http://localhost:4173
```

Run the **whole app from `preview`** before deploying. Dev server and production build differ in ways that only
show up here: import paths are case-sensitive on Linux hosts (`./Components/Card` works on Windows, breaks in
the cloud), unused code is tree-shaken, and env vars are frozen into the bundle.

Also check the build output size — one warning-free build and a `dist/` under a megabyte or two is normal for
this app. `dist/` is **generated**: it goes in `.gitignore`, never in git.

### Step 2 — env vars (`VITE_` only, never secret)

```bash
# .env.local  (gitignored — this is YOUR machine)
VITE_API_URL=http://localhost:5000
```

```jsx
// src/api/products.js
const BASE = import.meta.env.VITE_API_URL ?? "";
// today BASE is unused by the mock; tomorrow: fetch(`${BASE}/products`)
```

```bash
# .env.example  (committed — documents what's needed, values blank)
VITE_API_URL=
```

| Rule | Why |
| --- | --- |
| Only `VITE_`-prefixed vars reach client code | Vite exposes that prefix and nothing else |
| **Every `VITE_` var is public** | It's inlined into the shipped JS — anyone can read it. No API secrets, no tokens |
| Values are baked in **at build time** | Changing an env var on Vercel/Netlify requires a **redeploy**, not just a refresh |
| `.env.local` in `.gitignore`; `.env.example` in git | Keeps machine-specific values out, keeps requirements documented |

Secrets belong on a server — Node/Express from Day 16 onward, or a serverless function. Never in a `VITE_` var.

### Step 3 — the SPA rewrite (the classic deploy bug)

Your app is one `index.html` plus routes that exist only in JavaScript. A host serving files literally will
return **404 on refresh** at `/product/3` — the file `product/3/index.html` doesn't exist. Every static host
needs to be told: *any unknown path → `index.html`, let the router handle it.*

**Vercel** — `vercel.json` in the repo root:

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

**Netlify** — `public/_redirects` (Vite copies it into `dist/`):

```text
/*    /index.html   200
```

Test it after deploying: open the live site, click into a product, then **hard-refresh**. If you get the host's
404 page, the rewrite is missing or misplaced — the single most common "it worked locally" deployment failure.

---

## 6 · Deploy from GitHub — Vercel & Netlify

Both hosts deploy **from a Git repository**, so the flow is identical in spirit (and matches Day 6's advice:
commit first, deploy from the repo, never drag-and-drop a folder you'll forget to update).

```bash
git switch -c feature/cart-and-deploy
# … build the features over § 2–4, commit as you go …
git push -u origin feature/cart-and-deploy   # → PR → merge into main
```

Then:

1. **Push `main` to GitHub** (public repo — it's a portfolio piece).
2. **Import the repo** on [vercel.com](https://vercel.com) or [netlify.com](https://netlify.com) (sign in with GitHub).
3. **Framework preset:** Vite (auto-detected). Build command `npm run build`, output directory `dist`.
4. **Environment variables:** add any `VITE_*` keys from `.env.example` in the host's dashboard (Settings → Environment Variables).
5. **Deploy.** You get a URL like `product-app-yourname.vercel.app` — that's the link for your CV.
6. **Verify like a stranger:** open the URL on your phone, refresh on `/product/2`, add to cart, reload, complete a fake checkout.

| Behaviour | Vercel / Netlify default |
| --- | --- |
| push to `main` | production redeploy, automatically |
| open a PR | **preview deployment** with its own URL — review the change live before merging |
| change an env var | needs a redeploy to take effect (the value is baked into the build) |
| rollback | promote a previous deployment from the dashboard |

That PR-preview flow is the professional habit: **review the deployed change, then merge.**

### Step 4 — the README that makes it presentable

A repo with no README reads as abandoned. Minimum viable README:

```markdown
# Product App

A React product catalogue with search, filters, a details page per product,
and a persistent cart. [Live demo](https://your-app.vercel.app)

![Screenshot](./screenshot.png)

## Features
- Search + category filter + price sort
- Product details routed at /product/:id
- Cart with quantity controls, persisted in localStorage

## Tech
React 19 · Vite · React Router · Context API · Tailwind CSS

## Run locally
git clone <repo-url> && cd product-app
npm install
npm run dev

## Env vars
Copy .env.example to .env.local and fill in the values.
```

Add a screenshot (the deployed site, not localhost) and the live link at the top. Recruiters read the README
before the code.

---

## 7 · Practice — finish, deploy, document

**Time:** 120–150 min · **Deliverable:** the live URL + a merged PR + a README with the link.

```bash
git switch -c feature/cart-and-deploy
```

### Task A — routes + details page (30 min)

1. Add `product/:id`, `cart`, and `*` routes under the Day 11 `Layout` (§ 2).
2. Wrap each card's title/emoji in a `Link`; keep "Add to cart" a **sibling**, not a child of the link.
3. Build `ProductDetails` — `useParams` + `Number(id)`, `[id]` in the effect deps, and a real "Product not
   found" state for `/product/999`.
4. Click from grid → details → back; confirm both browser back and `navigate(-1)` work.

### Task B — cart context (35 min)

1. `CartContext` + `useCart` guard (§ 3); provider above `BrowserRouter` in `main.jsx`.
2. `add` increments an existing line instead of duplicating it; **derived** `count` and `total`.
3. Wire "Add to cart" on both the card and the details page. Click the same product twice → one row, `qty: 2`.
4. Navbar badge reads `count`; it must update from any route, with no props passed.

### Task C — cart page (30 min)

1. Line items with `− / +`, per-line total, Remove, and the grand total (§ 4).
2. `−` disabled at `qty === 1`; empty cart renders the empty state with a link back to the catalogue.
3. Refresh mid-cart — items survive (`useLocalStorage`). Open a second tab and note that it **doesn't** sync
   (fine for now — that needs storage events or a backend).
4. Stretch: "Clear cart" button (`setItems([])` — expose `clear` from the context).

### Task D — build, deploy, document (35 min)

1. `npm run build` clean → `npm run preview` → run through the full flow on the preview build.
2. Add `.env.example`, confirm `.env.local` and `dist/` are gitignored.
3. Add `vercel.json` **or** `public/_redirects` (§ 5). Push the branch, open a PR, check the **preview URL**.
4. Merge to `main` → production deploy → **hard-refresh on `/product/2`** → verify the rewrite.
5. Write the README (§ 6) with a screenshot and the live URL; add the link to your GitHub repo description.

```bash
git add .
git commit -m "Product details route with not-found state"
git commit -m "CartContext with add, remove, and quantity updates"
git commit -m "Cart page with totals and navbar badge"
git commit -m "Deploy config, env example, and project README"
git push -u origin feature/cart-and-deploy   # → PR → preview deploy → merge → live
```

---

## 8 · Cheat sheet

```jsx
// routes
<Route path="product/:id" element={<ProductDetails />} />
<Route path="cart" element={<Cart />} />
<Route path="*" element={<NotFound />} />

// details
const { id } = useParams();                 // string → Number(id)
const product = all.find((p) => p.id === Number(id));
if (!product) return <NotFound />;          // unknown URL is user input
useEffect(/* … */, [id]);                   // refetch when the param changes

// cart context
const { items, add, remove, setQty, count, total } = useCart();
add(product);              // new row qty 1, or existing row qty + 1
setQty(id, n);             // n <= 0 removes the row
remove(id);                // filter it out
count = items.reduce((n, i) => n + i.qty, 0);
total = items.reduce((n, i) => n + i.price * i.qty, 0);

// deploy
npm run build              // → dist/
npm run preview            // test the production build first
import.meta.env.VITE_API_URL   // public, baked in at build time
```

| Symptom | Cause | Fix |
| --- | --- | --- |
| refresh on `/product/2` → host 404 | no SPA rewrite | `vercel.json` rewrites or `_redirects` |
| "Add to cart" also opens the details page | button nested inside `Link` | make them siblings / `preventDefault` |
| details page shows the previous product | effect deps missing `id` | add `[id]` |
| `/product/999` crashes | no not-found guard | `find(...) ?? null` → not-found branch |
| same product appears twice in cart | `add` always appends | `find` first → increment `qty` |
| cart total disagrees with badge | totals stored in state | derive both from `items` |
| env var ignored on the live site | changed after build, or no `VITE_` prefix | redeploy; rename the key |
| styles/imports break only in prod | case-sensitive path on Linux | match file names exactly |

---

## 9 · Quick self-check

1. Why fetch the product list in `ProductDetails` instead of passing products through router state?
2. `useParams()` gives `"3"`; what breaks without `Number(id)`, and where else does this trap appear?
3. Why must `id` be in the effect's dependency array?
4. Why keep the "Add to cart" button outside the card's `Link`?
5. In `add`, why `find` before appending — and what do the two branches return?
6. Where do `count` and `total` live, and why not in `useState`?
7. What does `setQty(id, 0)` do, and why is the `−` button disabled at `qty === 1`?
8. Which components read the cart, and how many props did the cart require?
9. Why test with `npm run build` + `npm run preview` before deploying?
10. Why can't a `VITE_` environment variable hold an API secret?
11. What exactly is the "refresh on `/product/2` returns 404" problem, and what fixes it on Vercel vs Netlify?
12. You change an env var in the host dashboard — what else must happen before the site sees it?
13. What should the README contain, and why does it matter more than the code for a portfolio repo?

> Answers: (1) Router state is fragile (lost on refresh, not shareable); the URL is the source of truth, so the page loads what the URL names — and tomorrow that's a real `GET /products/:id`. (2) Strict `===` against numeric ids silently never matches — the page shows "not found" for a valid product. Same trap with `useSearchParams` and any API path segment. (3) The component stays mounted across `/product/1 → /product/2`; without the dep the effect never reruns and stale data is displayed. (4) A button inside an anchor is invalid HTML and triggers both actions — nested interactive elements hijack each other's clicks. (5) To distinguish "already in cart" (increment `qty` via `map`) from "new line" (append via spread); without it, clicking twice creates duplicate rows and a wrong total. (6) Inside `CartProvider`, derived with `reduce` over `items` — as state they'd be a second source of truth that drifts on any missed update. (7) Removes the line; the disabled button keeps the UI from reaching zero by accident, while the context stays safe if called elsewhere. (8) `ProductCard`/`ProductDetails` (write via `add`), `Navbar` (`count`), `Cart` (everything) — zero cart props; all through `useCart`. (9) Production differs: case-sensitive imports, tree-shaking, inlined env vars, minification — catch those before users do. (10) `VITE_` values are inlined into the public JS bundle at build time — anyone can read them; secrets belong on a server. (11) Static hosts look for a file at that path and 404; the fix is a catch-all rewrite to `index.html` — `vercel.json` rewrites on Vercel, `public/_redirects` on Netlify. (12) A redeploy — env values are baked in during the build, so an existing deployment keeps the old value. (13) Name, one-liner, live URL, screenshot, features, stack, run steps, env vars — it's the first (sometimes only) thing a reviewer reads, and a dead/undocumented repo reads as unfinished.

**Tomorrow — Day 15:** Node.js fundamentals. You've been *using* npm all along; tomorrow you learn what it
actually is — the event-driven model, CommonJS vs ES modules, `package.json` and scripts, and the `fs`/`path`
built-ins. First practice: a CLI script that reads JSON, filters it, and writes a result file — the same
data-in/data-out shape as today's app, minus the browser.
