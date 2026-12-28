import type {
  BlogPost,
  CurrencyCode,
  Product,
  SiteSettings,
} from '../types/content';
import { resolveSocialImageUrl } from './base64-media';

export interface BreadcrumbItem {
  name: string;
  path: string;
}

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  EUR: '€',
  USD: '$',
  GBP: '£',
};

export function formatMoney(amount: number, currency: CurrencyCode = 'EUR'): string {
  const symbol = CURRENCY_SYMBOLS[currency] || '€';
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toFixed(2)}`;
}

export function absoluteUrl(pathname: string, siteUrl: string): string {
  const base = siteUrl.replace(/\/+$/, '');
  if (pathname.startsWith('http://') || pathname.startsWith('https://')) {
    return pathname;
  }
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`;
  if (normalized === '/') return `${base}/`;
  const hasFileExt = /\.[a-z0-9]+$/i.test(normalized);
  if (hasFileExt || normalized.includes('?') || normalized.includes('#')) {
    return `${base}${normalized}`;
  }
  return `${base}${normalized.replace(/\/+$/, '')}/`;
}

import { getRealSocialUrls, LEGAL_CONFIG } from '../config/legal';

export function buildBaseGraph(settings: SiteSettings): Record<string, unknown>[] {
  const siteUrl = (LEGAL_CONFIG.siteUrl || settings.siteUrl).replace(/\/+$/, '');
  const realSocials = getRealSocialUrls();

  const orgNode: Record<string, unknown> = {
    '@type': 'Organization',
    '@id': `${siteUrl}/#organization`,
    name: LEGAL_CONFIG.brandName,
    url: `${siteUrl}/`,
    description: LEGAL_CONFIG.siteDescription,
    logo: {
      '@type': 'ImageObject',
      url: `${siteUrl}/favicon.svg`,
    },
  };

  if (realSocials.length > 0) {
    orgNode.sameAs = realSocials;
  }

  return [
    orgNode,
    {
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      url: `${siteUrl}/`,
      name: LEGAL_CONFIG.brandName,
      description: LEGAL_CONFIG.siteDescription,
      publisher: { '@id': `${siteUrl}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${siteUrl}/search?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ];
}

export function buildBreadcrumbSchema(
  items: BreadcrumbItem[],
  siteUrl: string
): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: absoluteUrl(item.path, siteUrl),
    })),
  };
}

export function buildArticleSchemas(
  post: BlogPost,
  wordCount: number,
  settings: SiteSettings
): Record<string, unknown>[] {
  const siteUrl = settings.siteUrl.replace(/\/+$/, '');
  const articleUrl = absoluteUrl(`/blog/${post.slug}`, siteUrl);
  const imageUrl = resolveSocialImageUrl(post.coverImage.dataUrl, siteUrl);

  const nodes: Record<string, unknown>[] = [
    {
      '@type': 'BlogPosting',
      '@id': `${articleUrl}#article`,
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': articleUrl,
      },
      headline: post.title,
      description: post.seo?.metaDescription || post.excerpt,
      image: [imageUrl],
      datePublished: post.publishedAt,
      dateModified: post.updatedAt || post.publishedAt,
      wordCount,
      articleSection: post.category,
      keywords: post.tags.join(', '),
      inLanguage: 'en',
      author: {
        '@type': 'Person',
        name: post.authorName,
        jobTitle: post.authorRole,
      },
      publisher: {
        '@id': `${siteUrl}/#organization`,
      },
    },
  ];

  if (post.faqs && post.faqs.length > 0) {
    nodes.push({
      '@type': 'FAQPage',
      '@id': `${articleUrl}#faq`,
      mainEntity: post.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  }

  return nodes;
}

export function buildProductSchema(
  product: Product,
  settings: SiteSettings
): Record<string, unknown> {
  const siteUrl = settings.siteUrl.replace(/\/+$/, '');
  const productUrl = absoluteUrl(`/shop/${product.slug}`, siteUrl);
  const images = product.images.map((img) =>
    resolveSocialImageUrl(img.dataUrl, siteUrl)
  );

  return {
    '@type': 'Product',
    '@id': `${productUrl}#product`,
    name: product.name,
    description: product.seo?.metaDescription || product.shortDescription,
    sku: product.sku,
    category: product.category,
    image: images,
    brand: {
      '@type': 'Brand',
      name: product.brand || settings.siteName,
    },
    offers: {
      '@type': 'Offer',
      url:
        product.fulfillmentMode === 'external' && product.affiliateUrl
          ? product.affiliateUrl
          : productUrl,
      priceCurrency: product.currency || settings.defaultCurrency,
      price: Number(product.price).toFixed(2),
      availability: product.inStock
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: {
        '@type': 'Organization',
        name:
          product.fulfillmentMode === 'external' && product.affiliateNetwork
            ? product.affiliateNetwork
            : settings.siteName,
      },
    },
  };
}

export function buildItemListSchema(
  title: string,
  items: Array<{ name: string; path: string; image?: string }>,
  siteUrl: string
): Record<string, unknown> {
  return {
    '@type': 'ItemList',
    name: title,
    numberOfItems: items.length,
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      url: absoluteUrl(item.path, siteUrl),
      ...(item.image ? { image: resolveSocialImageUrl(item.image, siteUrl) } : {}),
    })),
  };
}
