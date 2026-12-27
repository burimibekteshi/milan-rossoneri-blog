import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  DEFAULT_SITE_SETTINGS,
  SEED_PAGES,
  SEED_POSTS,
  SEED_PRODUCTS,
} from '../data/seed';
import { getFirebaseServices } from '../lib/firebase-client';
import {
  compressFileToBase64,
  estimateDataUrlBytes,
  formatKilobytes,
} from '../lib/image-base64';
import type {
  BlogPost,
  CurrencyCode,
  FaqItem,
  MediaImage,
  OrderRecord,
  Product,
  ProductType,
  ProductVariant,
  PublishStatus,
  SiteSettings,
  StaticPage,
} from '../types/content';

interface ContactMessageRecord {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  EUR: '€',
  USD: '$',
  GBP: '£',
};

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function initAdminApp(): void {
  const services = getFirebaseServices();
  const unconfiguredEl = document.getElementById('admin-unconfigured');
  const authGateEl = document.getElementById('admin-auth-gate');
  const workspaceEl = document.getElementById('admin-workspace');
  const authErrorEl = document.getElementById('admin-auth-error');
  const userEmailEl = document.getElementById('admin-user-email');
  const toastEl = document.getElementById('admin-toast');

  const showToast = (msg: string, isError = false) => {
    if (!toastEl) return;
    toastEl.innerHTML = `<div class="alert ${isError ? 'alert--error' : 'alert--success'}">${escapeHtml(msg)}</div>`;
    setTimeout(() => {
      if (toastEl) toastEl.innerHTML = '';
    }, 5500);
  };

  if (!services) {
    if (unconfiguredEl) unconfiguredEl.style.display = 'block';
    if (authGateEl) authGateEl.style.display = 'none';
    if (workspaceEl) workspaceEl.style.display = 'none';
    return;
  }

  const { auth, db } = services;

  let posts: BlogPost[] = [];
  let products: Product[] = [];
  let pages: StaticPage[] = [];
  let orders: OrderRecord[] = [];
  let messages: ContactMessageRecord[] = [];
  let settings: SiteSettings = { ...DEFAULT_SITE_SETTINGS };
  let deployHookUrl = '';

  let currentPostCover: MediaImage = {
    dataUrl: '/media/san-siro-twilight-milan.webp',
    alt: '',
    width: 1344,
    height: 756,
  };
  let currentProductImages: MediaImage[] = [];

  // ---------------------------------------------------------------------------
  // Authentication Handlers
  // ---------------------------------------------------------------------------
  const loginForm = document.getElementById('admin-login-form') as HTMLFormElement | null;
  const googleBtn = document.getElementById('admin-google-signin');
  const signOutBtn = document.getElementById('admin-signout-btn');

  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (authErrorEl) authErrorEl.innerHTML = '';
    const fd = new FormData(loginForm);
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err: any) {
      if (authErrorEl) {
        authErrorEl.innerHTML = `<div class="alert alert--error">${escapeHtml(err?.message || 'Sign-in failed')}</div>`;
      }
    }
  });

  googleBtn?.addEventListener('click', async () => {
    if (authErrorEl) authErrorEl.innerHTML = '';
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err: any) {
      if (authErrorEl) {
        authErrorEl.innerHTML = `<div class="alert alert--error">${escapeHtml(err?.message || 'Google sign-in failed')}</div>`;
      }
    }
  });

  signOutBtn?.addEventListener('click', () => signOut(auth));

  // ---------------------------------------------------------------------------
  // Tab Navigation
  // ---------------------------------------------------------------------------
  const tabBtns = document.querySelectorAll<HTMLButtonElement>('[data-admin-tab]');
  const tabPanels = document.querySelectorAll<HTMLElement>('[data-admin-panel]');

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.adminTab || 'posts';
      tabBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      tabPanels.forEach((panel) => {
        panel.style.display = panel.dataset.adminPanel === target ? 'block' : 'none';
      });
    });
  });

  // ---------------------------------------------------------------------------
  // Firestore Data Loading
  // ---------------------------------------------------------------------------
  async function loadAllData() {
    try {
      const [postSnap, prodSnap, pageSnap, settingsSnap, adminPrivSnap] = await Promise.all([
        getDocs(collection(db, 'posts')),
        getDocs(collection(db, 'products')),
        getDocs(collection(db, 'pages')),
        getDoc(doc(db, 'settings', 'site')),
        getDoc(doc(db, 'admin_settings', 'private')),
      ]);

      posts = postSnap.docs
        .map((d) => ({ slug: d.id, ...(d.data() as Omit<BlogPost, 'slug'>) }))
        .sort((a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime());

      products = prodSnap.docs
        .map((d) => ({ slug: d.id, ...(d.data() as Omit<Product, 'slug'>) }))
        .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());

      pages = pageSnap.docs.map((d) => ({
        slug: d.id,
        ...(d.data() as Omit<StaticPage, 'slug'>),
      }));

      if (settingsSnap.exists()) {
        settings = { ...DEFAULT_SITE_SETTINGS, ...(settingsSnap.data() as Partial<SiteSettings>) };
      }

      if (adminPrivSnap.exists()) {
        deployHookUrl = String(adminPrivSnap.data()?.deployHookUrl || '');
      }

      // Orders & Messages require admin read permissions
      try {
        const orderSnap = await getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc')));
        orders = orderSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) }));
      } catch {
        orders = [];
      }

      try {
        const msgSnap = await getDocs(
          query(collection(db, 'contact_messages'), orderBy('createdAt', 'desc'))
        );
        messages = msgSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ContactMessageRecord, 'id'>),
        }));
      } catch {
        messages = [];
      }

      renderPostList();
      renderProductList();
      renderPageList();
      renderOrderList();
      renderMessageList();
      hydrateSettingsForm();
    } catch (err: any) {
      showToast(
        `Could not load Firestore collections. Ensure your Firebase account has admin privileges in firestore.rules (${err?.message || 'Permission error'}).`,
        true
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Seed Starter Catalog into Firestore
  // ---------------------------------------------------------------------------
  document.getElementById('admin-seed-btn')?.addEventListener('click', async () => {
    if (!confirm('Upload the starter Milan Rossoneri blog posts, products, pages, and default settings into Firestore?')) {
      return;
    }
    try {
      await setDoc(doc(db, 'settings', 'site'), DEFAULT_SITE_SETTINGS, { merge: true });
      for (const post of SEED_POSTS) {
        await setDoc(doc(db, 'posts', post.slug), post, { merge: true });
      }
      for (const product of SEED_PRODUCTS) {
        await setDoc(doc(db, 'products', product.slug), product, { merge: true });
      }
      for (const page of SEED_PAGES) {
        await setDoc(doc(db, 'pages', page.slug), page, { merge: true });
      }
      showToast('Starter catalog seeded to Firestore! Click "Publish Live" when ready.');
      await loadAllData();
    } catch (err: any) {
      showToast(`Seed failed: ${err?.message || 'Check Firestore rules & admin claim'}`, true);
    }
  });

  // ---------------------------------------------------------------------------
  // Publish Live (Cloudflare Pages Deploy Hook)
  // ---------------------------------------------------------------------------
  document.getElementById('admin-publish-hook-btn')?.addEventListener('click', async () => {
    if (!deployHookUrl) {
      showToast(
        'Set your Cloudflare Pages Deploy Hook URL in Settings first (Cloudflare Pages -> Settings -> Builds & deployments -> Deploy hooks).',
        true
      );
      return;
    }
    try {
      await fetch(deployHookUrl, { method: 'POST', mode: 'no-cors' });
      showToast(
        'Cloudflare Pages rebuild triggered! Your static HTML pages, sitemap, and RSS feed will update globally in ~30–60 seconds.'
      );
    } catch (err: any) {
      showToast(`Could not trigger Deploy Hook: ${err?.message || 'Network error'}`, true);
    }
  });

  // ---------------------------------------------------------------------------
  // BLOG POSTS CRUD + Base64 Cover Uploader + Live SEO SERP Preview
  // ---------------------------------------------------------------------------
  const postListEl = document.getElementById('admin-post-list');
  const postForm = document.getElementById('admin-post-form') as HTMLFormElement | null;
  const postCoverPreview = document.getElementById('post-cover-preview') as HTMLImageElement | null;
  const postCoverStats = document.getElementById('post-cover-stats');
  const postCoverInput = document.getElementById('post-cover-file') as HTMLInputElement | null;

  function updatePostSerpPreview() {
    if (!postForm) return;
    const title = (postForm.elements.namedItem('title') as HTMLInputElement)?.value || '';
    const slug = (postForm.elements.namedItem('slug') as HTMLInputElement)?.value || slugify(title);
    const metaTitle =
      (postForm.elements.namedItem('metaTitle') as HTMLInputElement)?.value ||
      (title ? `${title} | ${settings.siteName}` : `${settings.siteName}`);
    const metaDesc =
      (postForm.elements.namedItem('metaDescription') as HTMLTextAreaElement)?.value ||
      (postForm.elements.namedItem('excerpt') as HTMLTextAreaElement)?.value ||
      'Write a compelling 130–155 character SEO description.';

    const urlEl = document.getElementById('post-serp-url');
    const titleEl = document.getElementById('post-serp-title');
    const descEl = document.getElementById('post-serp-desc');
    const counterEl = document.getElementById('post-seo-counters');

    if (urlEl) urlEl.textContent = `${settings.siteUrl}/blog/${slug || 'your-post-slug'}`;
    if (titleEl) titleEl.textContent = metaTitle.slice(0, 68);
    if (descEl) descEl.textContent = metaDesc.slice(0, 165);
    if (counterEl) {
      counterEl.textContent = `Title: ${metaTitle.length}/60 chars • Description: ${metaDesc.length}/160 chars`;
    }
  }

  function renderPostList() {
    if (!postListEl) return;
    if (posts.length === 0) {
      postListEl.innerHTML =
        '<p style="font-size: 0.86rem; color: var(--text-muted);">No Firestore posts yet. Click "+ New Post" or "Seed Starter Catalog".</p>';
      return;
    }
    postListEl.innerHTML = posts
      .map(
        (p) => `
        <button type="button" class="admin-list-item" data-edit-post="${escapeHtml(p.slug)}">
          <div style="display: flex; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.25rem;">
            <span class="tag ${p.status === 'published' ? 'tag--forest' : ''}">${escapeHtml(p.status)}</span>
            <span style="font-family: var(--font-mono); font-size: 0.7rem; color: var(--text-muted);">${escapeHtml(p.category)}</span>
          </div>
          <div style="font-weight: 600; font-size: 0.92rem;">${escapeHtml(p.title)}</div>
          <div style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-muted);">/blog/${escapeHtml(p.slug)}</div>
        </button>
      `
      )
      .join('');

    postListEl.querySelectorAll<HTMLButtonElement>('[data-edit-post]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = posts.find((p) => p.slug === btn.dataset.editPost);
        if (found) fillPostForm(found);
      });
    });
  }

  function fillPostForm(post?: BlogPost) {
    if (!postForm) return;
    const setVal = (name: string, val: string) => {
      const el = postForm.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
      if (el) el.value = val;
    };

    setVal('slug', post?.slug || '');
    setVal('title', post?.title || '');
    setVal('category', post?.category || 'Tactics');
    setVal('tags', (post?.tags || []).join(', '));
    setVal('status', post?.status || 'published');
    setVal('featured', post?.featured ? 'true' : 'false');
    setVal('authorName', post?.authorName || 'Lorenzo Bellini');
    setVal('authorRole', post?.authorRole || 'Editor');
    setVal('excerpt', post?.excerpt || '');
    setVal('content', post?.content || '');
    setVal('coverImageAlt', post?.coverImage?.alt || '');
    setVal('metaTitle', post?.seo?.metaTitle || '');
    setVal('metaDescription', post?.seo?.metaDescription || '');
    setVal('focusKeyword', post?.seo?.focusKeyword || '');
    setVal('relatedProductSlugs', (post?.relatedProductSlugs || []).join(', '));
    setVal(
      'faqs',
      (post?.faqs || []).map((f) => `${f.question} | ${f.answer}`).join('\n')
    );

    currentPostCover = post?.coverImage || {
      dataUrl: '/media/san-siro-twilight-milan.webp',
      alt: '',
      width: 1344,
      height: 756,
    };

    if (postCoverPreview) postCoverPreview.src = currentPostCover.dataUrl;
    if (postCoverStats) {
      postCoverStats.textContent = currentPostCover.dataUrl.startsWith('data:')
        ? `Base64 image: ${formatKilobytes(estimateDataUrlBytes(currentPostCover.dataUrl))} (auto-converted to static file at build time for SEO)`
        : `Static image path: ${currentPostCover.dataUrl}`;
    }
    updatePostSerpPreview();
  }

  document.getElementById('admin-new-post-btn')?.addEventListener('click', () => fillPostForm());

  postCoverInput?.addEventListener('change', async () => {
    const file = postCoverInput.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressFileToBase64(file, { maxWidth: 1344, maxBytes: 185 * 1024 });
      currentPostCover = {
        dataUrl: compressed.dataUrl,
        alt:
          (postForm?.elements.namedItem('coverImageAlt') as HTMLInputElement)?.value ||
          file.name.replace(/\.[^.]+$/, ''),
        width: compressed.width,
        height: compressed.height,
      };
      if (postCoverPreview) postCoverPreview.src = compressed.dataUrl;
      if (postCoverStats) {
        postCoverStats.textContent = `Compressed to ${compressed.mimeType} Base64 (${compressed.width}×${compressed.height}, ${formatKilobytes(compressed.byteSize)}) — safely within Firestore 1 MiB limit.`;
      }
    } catch (err: any) {
      showToast(err?.message || 'Image compression failed', true);
    }
  });

  ['title', 'slug', 'excerpt', 'metaTitle', 'metaDescription'].forEach((field) => {
    postForm?.elements.namedItem(field)?.addEventListener('input', updatePostSerpPreview);
  });

  postForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(postForm);
    const title = String(fd.get('title') || '').trim();
    const slug = slugify(String(fd.get('slug') || '') || title);
    if (!slug || !title) {
      showToast('Post title and slug are required.', true);
      return;
    }

    const existing = posts.find((p) => p.slug === slug);
    const now = new Date().toISOString();
    const faqs: FaqItem[] = String(fd.get('faqs') || '')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.includes('|'))
      .map((line) => {
        const [q, ...rest] = line.split('|');
        return { question: q.trim(), answer: rest.join('|').trim() };
      })
      .filter((f) => f.question && f.answer);

    const record: BlogPost = {
      slug,
      title,
      excerpt: String(fd.get('excerpt') || '').trim(),
      content: String(fd.get('content') || '').trim(),
      category: String(fd.get('category') || 'Tactics').trim(),
      tags: String(fd.get('tags') || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      authorName: String(fd.get('authorName') || 'Lorenzo Bellini').trim(),
      authorRole: String(fd.get('authorRole') || 'Editor').trim(),
      publishedAt: existing?.publishedAt || now,
      updatedAt: now,
      status: (String(fd.get('status') || 'published') as PublishStatus),
      featured: String(fd.get('featured')) === 'true',
      coverImage: {
        ...currentPostCover,
        alt: String(fd.get('coverImageAlt') || title).trim(),
      },
      seo: {
        metaTitle: String(fd.get('metaTitle') || '').trim(),
        metaDescription: String(fd.get('metaDescription') || '').trim(),
        focusKeyword: String(fd.get('focusKeyword') || '').trim(),
      },
      faqs,
      relatedProductSlugs: String(fd.get('relatedProductSlugs') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };

    try {
      await setDoc(doc(db, 'posts', slug), record);
      showToast(`Saved blog post "/blog/${slug}". Click "Publish Live" to rebuild static SEO pages.`);
      await loadAllData();
      fillPostForm(record);
    } catch (err: any) {
      showToast(`Failed to save post: ${err?.message || 'Error'}`, true);
    }
  });

  document.getElementById('admin-delete-post-btn')?.addEventListener('click', async () => {
    const slug = (postForm?.elements.namedItem('slug') as HTMLInputElement)?.value.trim();
    if (!slug || !confirm(`Delete post "${slug}" permanently?`)) return;
    try {
      await deleteDoc(doc(db, 'posts', slug));
      showToast(`Deleted post "${slug}".`);
      fillPostForm();
      await loadAllData();
    } catch (err: any) {
      showToast(`Delete failed: ${err?.message || 'Error'}`, true);
    }
  });

  // ---------------------------------------------------------------------------
  // PRODUCTS CRUD (Direct / Printify / Printful / Redbubble / Affiliate)
  // ---------------------------------------------------------------------------
  const productListEl = document.getElementById('admin-product-list');
  const productForm = document.getElementById('admin-product-form') as HTMLFormElement | null;
  const productImgInput = document.getElementById('product-images-file') as HTMLInputElement | null;
  const productImgGrid = document.getElementById('product-images-grid');
  const productDocMeterFill = document.getElementById('product-doc-meter-fill');
  const productDocMeterLabel = document.getElementById('product-doc-meter-label');

  function renderProductImageGallery() {
    if (!productImgGrid) return;
    const totalBytes = currentProductImages.reduce(
      (sum, img) => sum + (img.dataUrl.startsWith('data:') ? estimateDataUrlBytes(img.dataUrl) : 1024),
      0
    );
    const pct = Math.min(100, Math.round((totalBytes / (900 * 1024)) * 100));

    if (productDocMeterFill) {
      productDocMeterFill.style.width = `${pct}%`;
      productDocMeterFill.classList.toggle('is-warn', pct >= 60 && pct < 85);
      productDocMeterFill.classList.toggle('is-danger', pct >= 85);
    }
    if (productDocMeterLabel) {
      productDocMeterLabel.textContent = `Firestore Document Image Budget: ${formatKilobytes(totalBytes)} / 900 KB (${pct}%)`;
    }

    productImgGrid.innerHTML = currentProductImages
      .map(
        (img, idx) => `
        <div class="base64-thumb">
          <img src="${img.dataUrl}" alt="${escapeHtml(img.alt)}" />
          <button type="button" class="base64-thumb__remove" data-rm-prod-img="${idx}" aria-label="Remove image">&times;</button>
        </div>
      `
      )
      .join('');

    productImgGrid.querySelectorAll<HTMLButtonElement>('[data-rm-prod-img]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.rmProdImg);
        currentProductImages.splice(idx, 1);
        renderProductImageGallery();
      });
    });
  }

  function renderProductList() {
    if (!productListEl) return;
    if (products.length === 0) {
      productListEl.innerHTML =
        '<p style="font-size: 0.86rem; color: var(--text-muted);">No Firestore products yet. Click "+ New Product" or "Seed Starter Catalog".</p>';
      return;
    }
    productListEl.innerHTML = products
      .map(
        (p) => `
        <button type="button" class="admin-list-item" data-edit-product="${escapeHtml(p.slug)}">
          <div style="display: flex; justify-content: space-between; gap: 0.4rem; margin-bottom: 0.25rem;">
            <span class="tag tag--crimson">${escapeHtml(p.productType)}</span>
            <span style="font-family: var(--font-mono); font-size: 0.78rem; font-weight: 700;">${CURRENCY_SYMBOLS[p.currency || 'EUR'] || '€'}${Number(p.price).toFixed(2)}</span>
          </div>
          <div style="font-weight: 600; font-size: 0.92rem;">${escapeHtml(p.name)}</div>
          <div style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-muted);">${escapeHtml(p.sku)} &bull; ${escapeHtml(p.fulfillmentMode)}</div>
        </button>
      `
      )
      .join('');

    productListEl.querySelectorAll<HTMLButtonElement>('[data-edit-product]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = products.find((p) => p.slug === btn.dataset.editProduct);
        if (found) fillProductForm(found);
      });
    });
  }

  function fillProductForm(product?: Product) {
    if (!productForm) return;
    const setVal = (name: string, val: string) => {
      const el = productForm.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
      if (el) el.value = val;
    };

    setVal('slug', product?.slug || '');
    setVal('name', product?.name || '');
    setVal('sku', product?.sku || `MRB-${Math.floor(1000 + Math.random() * 9000)}`);
    setVal('category', product?.category || 'Apparel');
    setVal('brand', product?.brand || settings.siteName);
    setVal('productType', product?.productType || 'printify');
    setVal('fulfillmentMode', product?.fulfillmentMode || 'paypal');
    setVal('price', product ? String(product.price) : '34.00');
    setVal('compareAtPrice', product?.compareAtPrice ? String(product.compareAtPrice) : '');
    setVal('currency', product?.currency || settings.defaultCurrency);
    setVal('inStock', product?.inStock === false ? 'false' : 'true');
    setVal('status', product?.status || 'published');
    setVal('featured', product?.featured ? 'true' : 'false');
    setVal('shortDescription', product?.shortDescription || '');
    setVal('description', product?.description || '');
    setVal('shippingNote', product?.shippingNote || 'Printed to order • Ships with tracking');
    setVal('tags', (product?.tags || []).join(', '));
    setVal('highlights', (product?.highlights || []).join('\n'));
    setVal(
      'variants',
      (product?.variants || [])
        .map((v) => `${v.label} | ${v.priceDelta || 0} | ${v.skuSuffix || ''} | ${v.providerVariantId || ''}`)
        .join('\n')
    );
    setVal('externalProductId', product?.dropshipMeta?.externalProductId || '');
    setVal('supplierUrl', product?.dropshipMeta?.supplierUrl || '');
    setVal('productionTime', product?.dropshipMeta?.productionTime || '');
    setVal('fulfillmentNotes', product?.dropshipMeta?.fulfillmentNotes || '');
    setVal('affiliateUrl', product?.affiliateUrl || '');
    setVal('affiliateNetwork', product?.affiliateNetwork || '');
    setVal('affiliateCtaLabel', product?.affiliateCtaLabel || '');
    setVal('metaTitle', product?.seo?.metaTitle || '');
    setVal('metaDescription', product?.seo?.metaDescription || '');
    setVal('focusKeyword', product?.seo?.focusKeyword || '');

    currentProductImages = product?.images ? [...product.images] : [];
    renderProductImageGallery();
  }

  document.getElementById('admin-new-product-btn')?.addEventListener('click', () => fillProductForm());

  // Automatically default fulfillment mode when changing productType
  productForm?.elements.namedItem('productType')?.addEventListener('change', (e) => {
    const type = (e.target as HTMLSelectElement).value as ProductType;
    const modeEl = productForm.elements.namedItem('fulfillmentMode') as HTMLSelectElement | null;
    if (modeEl) {
      modeEl.value = type === 'affiliate' || type === 'redbubble' ? 'external' : 'paypal';
    }
  });

  productImgInput?.addEventListener('change', async () => {
    const files = Array.from(productImgInput.files || []);
    for (const file of files) {
      if (currentProductImages.length >= 4) {
        showToast('Maximum 4 Base64 images per product to stay safely inside Firestore free-tier 1 MiB limit.', true);
        break;
      }
      try {
        const compressed = await compressFileToBase64(file, { maxWidth: 1080, maxBytes: 165 * 1024 });
        currentProductImages.push({
          dataUrl: compressed.dataUrl,
          alt:
            (productForm?.elements.namedItem('name') as HTMLInputElement)?.value ||
            file.name.replace(/\.[^.]+$/, ''),
          width: compressed.width,
          height: compressed.height,
        });
      } catch (err: any) {
        showToast(err?.message || 'Could not compress image', true);
      }
    }
    productImgInput.value = '';
    renderProductImageGallery();
  });

  productForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(productForm);
    const name = String(fd.get('name') || '').trim();
    const slug = slugify(String(fd.get('slug') || '') || name);
    if (!slug || !name) {
      showToast('Product name and slug are required.', true);
      return;
    }

    const variants: ProductVariant[] = String(fd.get('variants') || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const parts = line.split('|').map((s) => s.trim());
        return {
          id: `v-${idx + 1}`,
          label: parts[0] || `Option ${idx + 1}`,
          priceDelta: Number(parts[1] || '0') || 0,
          skuSuffix: parts[2] || '',
          providerVariantId: parts[3] || '',
        };
      });

    const compareRaw = String(fd.get('compareAtPrice') || '').trim();
    const now = new Date().toISOString();
    const existing = products.find((p) => p.slug === slug);
    const productType = String(fd.get('productType') || 'direct') as ProductType;

    const record: Product = {
      slug,
      name,
      shortDescription: String(fd.get('shortDescription') || '').trim(),
      description: String(fd.get('description') || '').trim(),
      category: String(fd.get('category') || 'Apparel').trim(),
      tags: String(fd.get('tags') || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      sku: String(fd.get('sku') || `MRB-${slug.slice(0, 6).toUpperCase()}`).trim(),
      brand: String(fd.get('brand') || settings.siteName).trim(),
      productType,
      fulfillmentMode: String(fd.get('fulfillmentMode') || 'paypal') as 'paypal' | 'external',
      price: Number(fd.get('price') || '0'),
      compareAtPrice: compareRaw ? Number(compareRaw) : null,
      currency: (String(fd.get('currency') || settings.defaultCurrency) as CurrencyCode),
      inStock: String(fd.get('inStock')) !== 'false',
      shippingNote: String(fd.get('shippingNote') || '').trim(),
      variants,
      dropshipMeta: {
        providerName: productType.toUpperCase(),
        externalProductId: String(fd.get('externalProductId') || '').trim(),
        supplierUrl: String(fd.get('supplierUrl') || '').trim(),
        productionTime: String(fd.get('productionTime') || '').trim(),
        fulfillmentNotes: String(fd.get('fulfillmentNotes') || '').trim(),
      },
      affiliateUrl: String(fd.get('affiliateUrl') || '').trim(),
      affiliateNetwork: String(fd.get('affiliateNetwork') || '').trim(),
      affiliateCtaLabel: String(fd.get('affiliateCtaLabel') || '').trim(),
      images:
        currentProductImages.length > 0
          ? currentProductImages
          : [
              {
                dataUrl: '/media/curva-geometry-heavyweight-tee.webp',
                alt: name,
                width: 1152,
                height: 864,
              },
            ],
      highlights: String(fd.get('highlights') || '')
        .split('\n')
        .map((h) => h.trim())
        .filter(Boolean),
      seo: {
        metaTitle: String(fd.get('metaTitle') || '').trim(),
        metaDescription: String(fd.get('metaDescription') || '').trim(),
        focusKeyword: String(fd.get('focusKeyword') || '').trim(),
      },
      status: String(fd.get('status') || 'published') as PublishStatus,
      featured: String(fd.get('featured')) === 'true',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'products', slug), record);
      showToast(`Saved product "/shop/${slug}". Click "Publish Live" to update your static storefront.`);
      await loadAllData();
      fillProductForm(record);
    } catch (err: any) {
      showToast(`Failed to save product: ${err?.message || 'Error'}`, true);
    }
  });

  document.getElementById('admin-delete-product-btn')?.addEventListener('click', async () => {
    const slug = (productForm?.elements.namedItem('slug') as HTMLInputElement)?.value.trim();
    if (!slug || !confirm(`Delete product "${slug}" permanently?`)) return;
    try {
      await deleteDoc(doc(db, 'products', slug));
      showToast(`Deleted product "${slug}".`);
      fillProductForm();
      await loadAllData();
    } catch (err: any) {
      showToast(`Delete failed: ${err?.message || 'Error'}`, true);
    }
  });

  // ---------------------------------------------------------------------------
  // STATIC PAGES CRUD
  // ---------------------------------------------------------------------------
  const pageListEl = document.getElementById('admin-page-list');
  const pageForm = document.getElementById('admin-page-form') as HTMLFormElement | null;

  function renderPageList() {
    if (!pageListEl) return;
    if (pages.length === 0) {
      pageListEl.innerHTML =
        '<p style="font-size: 0.86rem; color: var(--text-muted);">No custom Firestore pages yet. Seed starter catalog or click "+ New Static Page".</p>';
      return;
    }
    pageListEl.innerHTML = pages
      .map(
        (p) => `
        <button type="button" class="admin-list-item" data-edit-page="${escapeHtml(p.slug)}">
          <div style="display: flex; justify-content: space-between;">
            <span class="tag">${escapeHtml(p.navPlacement)}</span>
            <span class="tag ${p.status === 'published' ? 'tag--forest' : ''}">${escapeHtml(p.status)}</span>
          </div>
          <div style="font-weight: 600; margin-top: 0.35rem;">${escapeHtml(p.title)}</div>
          <div style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-muted);">/${escapeHtml(p.slug)}</div>
        </button>
      `
      )
      .join('');

    pageListEl.querySelectorAll<HTMLButtonElement>('[data-edit-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = pages.find((p) => p.slug === btn.dataset.editPage);
        if (found) fillPageForm(found);
      });
    });
  }

  function fillPageForm(page?: StaticPage) {
    if (!pageForm) return;
    const setVal = (name: string, val: string) => {
      const el = pageForm.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
      if (el) el.value = val;
    };
    setVal('slug', page?.slug || '');
    setVal('title', page?.title || '');
    setVal('eyebrow', page?.eyebrow || '');
    setVal('subtitle', page?.subtitle || '');
    setVal('navPlacement', page?.navPlacement || 'header');
    setVal('status', page?.status || 'published');
    setVal('content', page?.content || '');
    setVal('metaTitle', page?.seo?.metaTitle || '');
    setVal('metaDescription', page?.seo?.metaDescription || '');
  }

  document.getElementById('admin-new-page-btn')?.addEventListener('click', () => fillPageForm());

  pageForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(pageForm);
    const title = String(fd.get('title') || '').trim();
    const slug = slugify(String(fd.get('slug') || '') || title);
    if (!slug || !title) {
      showToast('Page title and slug are required.', true);
      return;
    }

    const record: StaticPage = {
      slug,
      title,
      eyebrow: String(fd.get('eyebrow') || '').trim(),
      subtitle: String(fd.get('subtitle') || '').trim(),
      content: String(fd.get('content') || '').trim(),
      navPlacement: String(fd.get('navPlacement') || 'none') as 'header' | 'footer' | 'none',
      status: String(fd.get('status') || 'published') as PublishStatus,
      updatedAt: new Date().toISOString(),
      seo: {
        metaTitle: String(fd.get('metaTitle') || '').trim(),
        metaDescription: String(fd.get('metaDescription') || '').trim(),
      },
    };

    try {
      await setDoc(doc(db, 'pages', slug), record);
      showToast(`Saved static page "/${slug}".`);
      await loadAllData();
      fillPageForm(record);
    } catch (err: any) {
      showToast(`Failed to save page: ${err?.message || 'Error'}`, true);
    }
  });

  document.getElementById('admin-delete-page-btn')?.addEventListener('click', async () => {
    const slug = (pageForm?.elements.namedItem('slug') as HTMLInputElement)?.value.trim();
    if (!slug || !confirm(`Delete static page "/${slug}"?`)) return;
    try {
      await deleteDoc(doc(db, 'pages', slug));
      showToast(`Deleted static page "/${slug}".`);
      fillPageForm();
      await loadAllData();
    } catch (err: any) {
      showToast(`Delete failed: ${err?.message || 'Error'}`, true);
    }
  });

  // ---------------------------------------------------------------------------
  // ORDERS FULFILLMENT QUEUE (PayPal + Printify/Printful Manual Dispatch)
  // ---------------------------------------------------------------------------
  const orderListEl = document.getElementById('admin-order-list');

  function renderOrderList() {
    if (!orderListEl) return;
    if (orders.length === 0) {
      orderListEl.innerHTML =
        '<div class="alert">No PayPal orders recorded yet. Completed checkouts will appear here with customer shipping details and Printify/Printful SKU notes.</div>';
      return;
    }

    orderListEl.innerHTML = orders
      .map(
        (order) => `
        <div class="order-card">
          <div style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.75rem;">
            <div>
              <strong style="font-family: var(--font-mono);">${escapeHtml(order.orderNumber)}</strong>
              <span class="tag tag--crimson" style="margin-left: 0.5rem;">${escapeHtml(order.fulfillmentStatus)}</span>
              <div style="font-size: 0.82rem; color: var(--text-muted); margin-top: 0.2rem;">
                PayPal ID: <code>${escapeHtml(order.paypalOrderId)}</code> &bull; ${new Date(order.createdAt).toLocaleString()}
              </div>
            </div>
            <div style="font-family: var(--font-mono); font-weight: 700; font-size: 1.05rem;">
              ${CURRENCY_SYMBOLS[order.currency] || '€'}${Number(order.total).toFixed(2)}
            </div>
          </div>

          <div style="font-size: 0.88rem; margin-bottom: 0.75rem;">
            <strong>Buyer:</strong> ${escapeHtml(order.paypalPayerName)} (${escapeHtml(order.paypalPayerEmail)})<br />
            <strong>Ship To:</strong> ${escapeHtml(order.shippingAddress?.fullName)}, ${escapeHtml(order.shippingAddress?.line1)} ${escapeHtml(order.shippingAddress?.city)} ${escapeHtml(order.shippingAddress?.postalCode)} ${escapeHtml(order.shippingAddress?.countryCode)}
          </div>

          <ul style="margin: 0 0 0.85rem; padding-left: 1.2rem; font-size: 0.88rem;">
            ${(order.items || [])
              .map(
                (i) => `
                <li>
                  <strong>${i.quantity}× ${escapeHtml(i.name)}</strong> (${escapeHtml(i.variantLabel)}) —
                  <code>${escapeHtml(i.sku)}</code> [${escapeHtml(i.productType.toUpperCase())}]
                  ${i.externalProductId ? `&bull; Provider ID: <code>${escapeHtml(i.externalProductId)}</code>` : ''}
                  ${i.supplierUrl ? ` <a href="${escapeHtml(i.supplierUrl)}" target="_blank" rel="noopener noreferrer" style="color: var(--crimson); text-decoration: underline;">Open Supplier &nearr;</a>` : ''}
                </li>
              `
              )
              .join('')}
          </ul>

          <div style="display: flex; flex-wrap: wrap; gap: 0.65rem; align-items: center;">
            <select class="select" style="max-width: 220px;" data-order-status="${escapeHtml(order.id || '')}">
              ${(['pending', 'sent_to_supplier', 'shipped', 'delivered', 'cancelled'] as const)
                .map(
                  (st) =>
                    `<option value="${st}" ${order.fulfillmentStatus === st ? 'selected' : ''}>${st}</option>`
                )
                .join('')}
            </select>
            <button type="button" class="btn btn--outline btn--sm" data-save-order="${escapeHtml(order.id || '')}">
              Update Fulfillment Status
            </button>
          </div>
        </div>
      `
      )
      .join('');

    orderListEl.querySelectorAll<HTMLButtonElement>('[data-save-order]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.saveOrder;
        if (!id) return;
        const select = orderListEl.querySelector<HTMLSelectElement>(`[data-order-status="${id}"]`);
        const nextStatus = select?.value || 'pending';
        try {
          await updateDoc(doc(db, 'orders', id), { fulfillmentStatus: nextStatus });
          showToast(`Order status updated to "${nextStatus}".`);
          await loadAllData();
        } catch (err: any) {
          showToast(`Could not update order: ${err?.message || 'Error'}`, true);
        }
      });
    });
  }

  // ---------------------------------------------------------------------------
  // CONTACT MESSAGES
  // ---------------------------------------------------------------------------
  const messageListEl = document.getElementById('admin-message-list');

  function renderMessageList() {
    if (!messageListEl) return;
    if (messages.length === 0) {
      messageListEl.innerHTML = '<div class="alert">No contact messages yet.</div>';
      return;
    }
    messageListEl.innerHTML = messages
      .map(
        (m) => `
        <div class="order-card">
          <div style="display: flex; justify-content: space-between; gap: 0.75rem;">
            <strong>${escapeHtml(m.subject)}</strong>
            <button type="button" class="btn btn--ghost btn--sm" data-del-msg="${escapeHtml(m.id)}">Delete</button>
          </div>
          <div style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 0.5rem;">
            From ${escapeHtml(m.name)} (${escapeHtml(m.email)}) &bull; ${new Date(m.createdAt).toLocaleString()}
          </div>
          <p style="margin: 0; font-size: 0.92rem; white-space: pre-wrap;">${escapeHtml(m.message)}</p>
        </div>
      `
      )
      .join('');

    messageListEl.querySelectorAll<HTMLButtonElement>('[data-del-msg]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.delMsg;
        if (!id) return;
        try {
          await deleteDoc(doc(db, 'contact_messages', id));
          showToast('Message deleted.');
          await loadAllData();
        } catch (err: any) {
          showToast(`Delete failed: ${err?.message || 'Error'}`, true);
        }
      });
    });
  }

  // ---------------------------------------------------------------------------
  // SITE SETTINGS & PRIVATE DEPLOY HOOK
  // ---------------------------------------------------------------------------
  const settingsForm = document.getElementById('admin-settings-form') as HTMLFormElement | null;

  function hydrateSettingsForm() {
    if (!settingsForm) return;
    const setVal = (name: string, val: string) => {
      const el = settingsForm.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
      if (el) el.value = val;
    };
    setVal('siteName', settings.siteName);
    setVal('tagline', settings.tagline);
    setVal('siteDescription', settings.siteDescription);
    setVal('siteUrl', settings.siteUrl);
    setVal('defaultCurrency', settings.defaultCurrency);
    setVal('paypalClientId', settings.paypalClientId);
    setVal('paypalMode', settings.paypalMode);
    setVal('contactEmail', settings.contactEmail);
    setVal('shippingFlatRate', String(settings.shippingFlatRate));
    setVal('freeShippingThreshold', String(settings.freeShippingThreshold));
    setVal('affiliateDisclosureBanner', settings.affiliateDisclosureBanner);
    setVal('deployHookUrl', deployHookUrl);
  }

  settingsForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(settingsForm);
    const currency = (String(fd.get('defaultCurrency') || 'EUR') as CurrencyCode);

    const updated: SiteSettings = {
      siteName: String(fd.get('siteName') || "Milan Rossoneri's Blog").trim(),
      tagline: String(fd.get('tagline') || '').trim(),
      siteDescription: String(fd.get('siteDescription') || '').trim(),
      siteUrl: String(fd.get('siteUrl') || '').trim().replace(/\/+$/, ''),
      defaultCurrency: currency,
      currencySymbol: CURRENCY_SYMBOLS[currency] || '€',
      paypalClientId: String(fd.get('paypalClientId') || '').trim(),
      paypalMode: String(fd.get('paypalMode') || 'sandbox') as 'sandbox' | 'live',
      contactEmail: String(fd.get('contactEmail') || '').trim(),
      shippingFlatRate: Number(fd.get('shippingFlatRate') || '5.9'),
      freeShippingThreshold: Number(fd.get('freeShippingThreshold') || '75'),
      affiliateDisclosureBanner: String(fd.get('affiliateDisclosureBanner') || '').trim(),
      socialLinks: settings.socialLinks,
    };

    const nextHook = String(fd.get('deployHookUrl') || '').trim();

    try {
      await setDoc(doc(db, 'settings', 'site'), updated, { merge: true });
      await setDoc(
        doc(db, 'admin_settings', 'private'),
        { deployHookUrl: nextHook, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      settings = updated;
      deployHookUrl = nextHook;
      showToast('Site settings & private Deploy Hook saved to Firestore!');
    } catch (err: any) {
      showToast(`Failed to save settings: ${err?.message || 'Error'}`, true);
    }
  });

  // ---------------------------------------------------------------------------
  // Auth Observer
  // ---------------------------------------------------------------------------
  onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (authGateEl) authGateEl.style.display = 'none';
      if (workspaceEl) workspaceEl.style.display = 'block';
      if (userEmailEl) userEmailEl.textContent = user.email || user.uid;
      await loadAllData();
      fillPostForm();
      fillProductForm();
      fillPageForm();
    } else {
      if (authGateEl) authGateEl.style.display = 'block';
      if (workspaceEl) workspaceEl.style.display = 'none';
    }
  });
}
