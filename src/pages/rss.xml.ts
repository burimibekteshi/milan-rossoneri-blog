import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { loadSiteData } from '../lib/content-loader';

export const GET: APIRoute = async () => {
  const { settings, posts } = await loadSiteData();

  return rss({
    title: settings.siteName,
    description: settings.siteDescription,
    site: settings.siteUrl,
    items: posts.map((post) => ({
      title: post.title,
      pubDate: new Date(post.publishedAt),
      description: post.excerpt,
      link: `/blog/${post.slug}`,
      categories: [post.category, ...post.tags],
      author: post.authorName,
    })),
    customData: '<language>en-us</language>',
  });
};
