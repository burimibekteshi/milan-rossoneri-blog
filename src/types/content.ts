export type PublishStatus = 'published' | 'draft';

export type ProductType =
  | 'direct'
  | 'printify'
  | 'printful'
  | 'redbubble'
  | 'affiliate';

export type FulfillmentMode = 'paypal' | 'external';

export type CurrencyCode = 'EUR' | 'USD' | 'GBP';

export interface SeoFields {
  metaTitle?: string;
  metaDescription?: string;
  focusKeyword?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
}

export interface MediaImage {
  /** Base64 Data URI stored in Firestore, or static /media/... path */
  dataUrl: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string[];
  authorName: string;
  authorRole: string;
  publishedAt: string;
  updatedAt: string;
  status: PublishStatus;
  featured: boolean;
  coverImage: MediaImage;
  seo: SeoFields;
  faqs: FaqItem[];
  relatedProductSlugs: string[];
}

export interface ProductVariant {
  id: string;
  label: string;
  priceDelta?: number;
  skuSuffix?: string;
  providerVariantId?: string;
}

export interface DropshipMeta {
  providerName?: string;
  externalProductId?: string;
  supplierUrl?: string;
  productionTime?: string;
  fulfillmentNotes?: string;
}

export interface Product {
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  category: string;
  tags: string[];
  sku: string;
  brand: string;
  productType: ProductType;
  fulfillmentMode: FulfillmentMode;
  price: number;
  compareAtPrice?: number | null;
  currency: CurrencyCode;
  inStock: boolean;
  shippingNote: string;
  variants: ProductVariant[];
  dropshipMeta?: DropshipMeta;
  affiliateUrl?: string;
  affiliateNetwork?: string;
  affiliateCtaLabel?: string;
  images: MediaImage[];
  highlights: string[];
  seo: SeoFields;
  status: PublishStatus;
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StaticPage {
  slug: string;
  title: string;
  subtitle: string;
  eyebrow?: string;
  content: string;
  navPlacement: 'header' | 'footer' | 'none';
  status: PublishStatus;
  updatedAt: string;
  seo: SeoFields;
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  siteDescription: string;
  siteUrl: string;
  defaultCurrency: CurrencyCode;
  currencySymbol: string;
  paypalClientId: string;
  paypalMode: 'sandbox' | 'live';
  contactEmail: string;
  shippingFlatRate: number;
  freeShippingThreshold: number;
  affiliateDisclosureBanner: string;
  socialLinks: {
    x?: string;
    instagram?: string;
    youtube?: string;
  };
}

export interface OrderItem {
  productSlug: string;
  name: string;
  sku: string;
  productType: ProductType;
  variantLabel: string;
  quantity: number;
  unitPrice: number;
  externalProductId?: string;
  supplierUrl?: string;
}

export interface OrderRecord {
  id?: string;
  orderNumber: string;
  paypalOrderId: string;
  paypalPayerEmail: string;
  paypalPayerName: string;
  paypalStatus: string;
  currency: CurrencyCode;
  subtotal: number;
  shipping: number;
  total: number;
  items: OrderItem[];
  shippingAddress: {
    fullName: string;
    line1: string;
    line2?: string;
    city: string;
    state?: string;
    postalCode: string;
    countryCode: string;
  };
  fulfillmentStatus: 'pending' | 'sent_to_supplier' | 'shipped' | 'delivered' | 'cancelled';
  fulfillmentNotes?: string;
  createdAt: string;
}
