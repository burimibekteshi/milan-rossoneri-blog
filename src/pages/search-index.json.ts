import type { APIRoute } from 'astro';
import { loadSiteData } from '../lib/content-loader';

export const GET: APIRoute = async () => {
  const { posts, products, pages } = await loadSiteData();

  const index = [
    ...posts.map((post) => ({
      type: 'article',
      title: post.title,
      description: post.excerpt,
      url: `/blog/${post.slug}`,
      category: post.category,
      tags: post.tags,
      image: post.coverImage.dataUrl,
      meta: post.publishedAt,
    })),
    ...products.map((product) => ({
      type: 'product',
      title: product.name,
      description: product.shortDescription,
      url: `/shop/${product.slug}`,
      category: product.category,
      tags: [product.productType, ...product.tags],
      image: product.images[0]?.dataUrl || '',
      price: product.price,
      currency: product.currency,
      fulfillmentMode: product.fulfillmentMode,
      productType: product.productType,
    })),
    ...pages.map((page) => ({
      type: 'page',
      title: page.title,
      description: page.subtitle,
      url: `/${page.slug}`,
      category: 'Page',
      tags: [],
      image: '',
    })),
  ];

  return new Response(JSON.stringify(index), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
