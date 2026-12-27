# Milan Rossoneri's Blog

An SEO-first static publication, dropshipping e-commerce storefront (Printify, Printful, Redbubble, direct stock), and affiliate gear platform built with **Astro**, **Firebase Spark (Free Tier)**, **Base64 media storage**, **PayPal JS SDK**, and **Cloudflare Pages**.

---

## Why Astro Static (SSG) + Firebase + Cloudflare Pages?

- **100% Pre-Rendered Static HTML**: Zero client-side JS bloat on public pages, sub-50ms global edge TTFB on Cloudflare Pages, and effortless Core Web Vitals.
- **Zero Firestore Reads per Visitor**: At build time (`npm run build`), Astro fetches published content once from Firestore's REST API and compiles every post, product, category archive, static page, `sitemap-index.xml`, `rss.xml`, and `search-index.json`. Even a viral traffic spike stays comfortably inside Firebase's Spark free tier.
- **SEO-Safe Base64 Images**: Inside `/admin`, uploaded images are compressed client-side to WebP Base64 (under 185 KB) and saved directly inside Firestore documents (zero Firebase Storage required). At build time, `src/lib/base64-media.ts` automatically decodes Firestore Base64 images into real cacheable static files under `/media/generated/` so Google Images, `og:image`, Twitter Cards, and JSON-LD `Product`/`Article` schemas get real crawlable HTTPS URLs.
- **Complete Technical SEO**: Self-referencing canonical tags, OpenGraph & Twitter Cards, `@graph` JSON-LD (`Organization`, `WebSite` with `SearchAction`, `BlogPosting`, `FAQPage`, `Product` + `Offer`, `BreadcrumbList`, `ItemList`), automatic H2/H3 Table of Contents, semantic HTML5, `rel="sponsored noopener noreferrer"` on affiliate links, and `robots.txt` + `sitemap-index.xml`.

---

## Quick Start (Local Development)

```bash
npm install
cp .env.example .env
npm run dev
```

Without Firebase keys configured, the site automatically renders using the built-in Rossoneri editorial & shop seed catalog (`src/data/seed.ts`).

---

## Production Setup Guide

### 1. Create a Firebase Spark (Free Tier) Project
1. Go to [Firebase Console](https://console.firebase.google.com/) and create a project on the **Spark (Free)** plan.
2. Enable **Cloud Firestore** (Standard edition) and **Authentication** (Email/Password and/or Google).
3. Register a **Web App** (`</>`) to obtain your `PUBLIC_FIREBASE_*` keys.
4. Deploy `firestore.rules` and `firestore.indexes.json` from this repo (via Firebase Console Rules tab or `npx firebase-tools deploy --only firestore`).
5. **Grant yourself Admin access**:
   - Sign up or create your user account in **Firebase Authentication → Users**, and copy your **User UID**.
   - In **Firestore Database**, create a collection named `admins` and add a document whose **Document ID = your User UID** with field `role: "admin"` (and verify your email address in Firebase Auth).

### 2. Connect GitHub → Cloudflare Pages
1. Open [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select `burimibekteshi/milan-rossoneri-blog`.
3. Configure build settings:
   - **Framework preset**: `Astro`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Add your environment variables under **Settings → Environment variables**:
   - `SITE_URL` (your production domain, e.g., `https://milanrossoneriblog.com`)
   - `PUBLIC_FIREBASE_API_KEY`
   - `PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `PUBLIC_FIREBASE_PROJECT_ID`
   - `PUBLIC_FIREBASE_APP_ID`
   - `PUBLIC_PAYPAL_CLIENT_ID`
5. Create a **Deploy Hook** (**Settings → Builds & deployments → Deploy hooks**) and paste that URL inside `/admin → Site Settings → Cloudflare Pages Deploy Hook URL`. Now clicking **"Publish Live to Cloudflare Pages"** inside `/admin` rebuilds and publishes all your Firestore changes globally in ~30 seconds!

### 3. Configure PayPal Checkout & Dropshipping
1. Create a REST App in the [PayPal Developer Dashboard](https://developer.paypal.com/) to get your Sandbox / Live **Client ID**.
2. Paste your Client ID into `PUBLIC_PAYPAL_CLIENT_ID` (or inside `/admin → Site Settings`).
3. **Product Fulfillment Modes**:
   - `direct`, `printify`, `printful` → Check out on-site via **PayPal Smart Buttons**. Completed orders are logged to Firestore `orders` with buyer shipping details, SKUs, variant labels, and supplier dashboard links so you can fulfill them cleanly in Printify or Printful.
   - `redbubble`, `affiliate` → Link directly to your Redbubble store or affiliate partner using `rel="sponsored noopener noreferrer"` with built-in FTC/EU affiliate disclosures.

---

## Project Structure

```text
├── astro.config.mjs          # Static SSG + @astrojs/sitemap configuration
├── firebase.json             # Firestore rules & indexes mapping
├── firestore.rules           # Production security rules (public published read, admin CMS write)
├── firestore.indexes.json    # Composite indexes for free-tier queries
├── public/
│   ├── _headers              # Cloudflare Pages security & immutable cache headers
│   ├── _redirects            # SEO URL redirects
│   └── media/                # Optimized WebP & JPEG editorial/product photography
└── src/
    ├── components/           # SeoHead, Header, Footer, CartDrawer, PostCard, ProductCard
    ├── data/seed.ts          # Initial Milan Rossoneri's Blog articles, products & pages
    ├── layouts/BaseLayout.astro
    ├── lib/                  # content-loader, base64-media, image-base64, seo, markdown, cart-store, firebase-client
    ├── pages/                # Home, Blog, Category, Article, Shop, Product, Static Pages, Search, Admin, RSS, Robots
    ├── scripts/admin-app.ts  # Browser Admin CMS studio logic
    └── styles/               # Pure Vanilla CSS design system (global.css, admin.css)
```
