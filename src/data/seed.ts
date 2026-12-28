import { LEGAL_CONFIG } from '../config/legal';
import type { BlogPost, Product, SiteSettings, StaticPage } from '../types/content';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  siteName: LEGAL_CONFIG.brandName,
  tagline: LEGAL_CONFIG.tagline,
  siteDescription: LEGAL_CONFIG.siteDescription,
  siteUrl: LEGAL_CONFIG.siteUrl,
  defaultCurrency: 'EUR',
  currencySymbol: '€',
  paypalClientId: process.env.PUBLIC_PAYPAL_CLIENT_ID || '',
  paypalMode: 'sandbox',
  contactEmail: LEGAL_CONFIG.contactEmail,
  shippingFlatRate: 5.9,
  freeShippingThreshold: 75,
  affiliateDisclosureBanner:
    'Some outbound links may be affiliate links. If you purchase through them, Red & Black Report may earn a commission at no extra cost to you.',
  socialLinks: {
    x: LEGAL_CONFIG.socialLinks.x,
    instagram: LEGAL_CONFIG.socialLinks.instagram,
    youtube: LEGAL_CONFIG.socialLinks.youtube,
  },
};

/**
 * Previously seeded AI-generated placeholder articles (containing invented quotes,
 * lifestyle filler, and fictional author bios) have been removed from the public
 * seed so only verified human essays or deterministic match reports are published.
 */
export const SEED_POSTS: BlogPost[] = [];

/**
 * Previously seeded high-risk / unfulfillable placeholder shop listings have been
 * removed. Shop currently displays a clean "Shop Launching Soon" preview state
 * using src/data/shopPreview.ts with zero fake prices or checkout links.
 */
export const SEED_PRODUCTS: Product[] = [];

/**
 * All 8 core legal and trust pages (/disclaimer/, /affiliate-disclosure/,
 * /privacy-policy/, /terms/, /refunds-shipping/, /copyright-dmca/, /about/,
 * /contact/) are built as dedicated static Astro routes under src/pages/.
 */
export const SEED_PAGES: StaticPage[] = [];
