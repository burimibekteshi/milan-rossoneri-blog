import {
  DEFAULT_SITE_SETTINGS,
  SEED_PAGES,
  SEED_POSTS,
  SEED_PRODUCTS,
} from '../data/seed';
import type {
  BlogPost,
  Product,
  SiteSettings,
  StaticPage,
} from '../types/content';
import { resolveBuildTimeImage } from './base64-media';

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

interface FirestoreDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((item) => decodeFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields || {};
    for (const [key, fieldVal] of Object.entries(fields)) {
      out[key] = decodeFirestoreValue(fieldVal);
    }
    return out;
  }
  return undefined;
}

function decodeDocument<T>(doc: FirestoreDocument): T {
  const obj: Record<string, unknown> = {};
  const fields = doc.fields || {};
  for (const [k, v] of Object.entries(fields)) {
    obj[k] = decodeFirestoreValue(v);
  }
  const docId = doc.name.split('/').pop();
  if (docId && !obj.slug) {
    obj.slug = docId;
  }
  return obj as T;
}

async function fetchFirestoreCollection<T>(collectionName: string): Promise<T[]> {
  const projectId =
    process.env.PUBLIC_FIREBASE_PROJECT_ID || import.meta.env.PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) return [];

  const apiKey =
    process.env.PUBLIC_FIREBASE_API_KEY || import.meta.env.PUBLIC_FIREBASE_API_KEY;
  const keyParam = apiKey ? `?key=${encodeURIComponent(apiKey)}` : '';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents:runQuery${keyParam}`;

  const body = {
    structuredQuery: {
      from: [{ collectionId: collectionName }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'status' },
          op: 'EQUAL',
          value: { stringValue: 'published' },
        },
      },
      limit: 300,
    },
  };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      console.warn(`[content-loader] Firestore REST :runQuery ${collectionName} returned HTTP ${res.status}; using seed fallback.`);
      return [];
    }
    const rows = (await res.json()) as Array<{ document?: FirestoreDocument }>;
    return rows
      .filter((row): row is { document: FirestoreDocument } => Boolean(row.document))
      .map((row) => decodeDocument<T>(row.document));
  } catch (err) {
    console.warn(`[content-loader] Could not reach Firestore for ${collectionName}; using seed fallback.`, err);
    return [];
  }
}

async function fetchFirestoreDoc<T>(collectionName: string, docId: string): Promise<T | null> {
  const projectId =
    process.env.PUBLIC_FIREBASE_PROJECT_ID || import.meta.env.PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) return null;

  const apiKey =
    process.env.PUBLIC_FIREBASE_API_KEY || import.meta.env.PUBLIC_FIREBASE_API_KEY;
  const keyParam = apiKey ? `?key=${encodeURIComponent(apiKey)}` : '';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}${keyParam}`;

  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const doc = (await res.json()) as FirestoreDocument;
    if (!doc.fields) return null;
    return decodeDocument<T>(doc);
  } catch {
    return null;
  }
}

export interface SiteDataBundle {
  settings: SiteSettings;
  posts: BlogPost[];
  products: Product[];
  pages: StaticPage[];
  source: 'firestore' | 'seed';
}

let buildCachePromise: Promise<SiteDataBundle> | null = null;

/**
 * Loads all published site content once per Astro static build.
 * Pulls live published documents from Firestore REST API when configured,
 * materializes Firestore Base64 images into real static files under
 * `public/media/generated/` for optimal SEO & OpenGraph indexing, and falls back
 * seamlessly to the curated Rossoneri seed dataset when Firestore is not configured.
 */
export function loadSiteData(): Promise<SiteDataBundle> {
  if (!buildCachePromise) {
    buildCachePromise = (async () => {
      const [remoteSettings, remotePosts, remoteProducts, remotePages] = await Promise.all([
        fetchFirestoreDoc<Partial<SiteSettings>>('settings', 'site'),
        fetchFirestoreCollection<BlogPost>('posts'),
        fetchFirestoreCollection<Product>('products'),
        fetchFirestoreCollection<StaticPage>('pages'),
      ]);

      const hasRemote =
        Boolean(remoteSettings) ||
        remotePosts.length > 0 ||
        remoteProducts.length > 0 ||
        remotePages.length > 0;

      const settings: SiteSettings = {
        ...DEFAULT_SITE_SETTINGS,
        ...(remoteSettings || {}),
        siteUrl:
          (remoteSettings?.siteUrl || DEFAULT_SITE_SETTINGS.siteUrl).replace(/\/+$/, ''),
        socialLinks: {
          ...DEFAULT_SITE_SETTINGS.socialLinks,
          ...(remoteSettings?.socialLinks || {}),
        },
      };

      const rawPosts =
        remotePosts.filter((p) => p && p.status === 'published' && p.slug).length > 0
          ? remotePosts.filter((p) => p && p.status === 'published' && p.slug)
          : SEED_POSTS;

      const posts: BlogPost[] = rawPosts
        .map((post) => ({
          ...post,
          tags: Array.isArray(post.tags) ? post.tags : [],
          faqs: Array.isArray(post.faqs) ? post.faqs : [],
          relatedProductSlugs: Array.isArray(post.relatedProductSlugs)
            ? post.relatedProductSlugs
            : [],
          seo: post.seo || {},
          coverImage: resolveBuildTimeImage(
            post.coverImage || {
              dataUrl: '/media/san-siro-twilight-milan.webp',
              alt: post.title,
              width: 1344,
              height: 756,
            },
            `post-${post.slug}`
          ),
        }))
        .sort(
          (a, b) =>
            new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime()
        );

      const rawProducts =
        remoteProducts.filter((p) => p && p.status === 'published' && p.slug).length > 0
          ? remoteProducts.filter((p) => p && p.status === 'published' && p.slug)
          : SEED_PRODUCTS;

      const products: Product[] = rawProducts
        .map((product) => {
          const images =
            Array.isArray(product.images) && product.images.length > 0
              ? product.images.map((img, idx) =>
                  resolveBuildTimeImage(img, `product-${product.slug}-${idx + 1}`)
                )
              : [
                  {
                    dataUrl: '/media/curva-geometry-heavyweight-tee.webp',
                    alt: product.name,
                    width: 1152,
                    height: 864,
                  },
                ];

          return {
            ...product,
            tags: Array.isArray(product.tags) ? product.tags : [],
            variants: Array.isArray(product.variants) ? product.variants : [],
            highlights: Array.isArray(product.highlights) ? product.highlights : [],
            seo: product.seo || {},
            currency: product.currency || settings.defaultCurrency,
            fulfillmentMode:
              product.fulfillmentMode ||
              (product.productType === 'affiliate' || product.productType === 'redbubble'
                ? 'external'
                : 'paypal'),
            images,
          };
        })
        .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));

      const mergedPageMap = new Map<string, StaticPage>();
      for (const seedPage of SEED_PAGES) {
        mergedPageMap.set(seedPage.slug, seedPage);
      }
      for (const remotePage of remotePages) {
        if (remotePage && remotePage.status === 'published' && remotePage.slug) {
          mergedPageMap.set(remotePage.slug, {
            ...remotePage,
            seo: remotePage.seo || {},
          });
        }
      }

      return {
        settings,
        posts,
        products,
        pages: Array.from(mergedPageMap.values()),
        source: hasRemote ? 'firestore' : 'seed',
      };
    })();
  }

  return buildCachePromise;
}

export function slugifyTerm(term: string): string {
  return term
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}
