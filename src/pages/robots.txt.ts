import type { APIRoute } from 'astro';
import { loadSiteData } from '../lib/content-loader';

export const GET: APIRoute = async () => {
  const { settings } = await loadSiteData();
  const siteUrl = settings.siteUrl.replace(/\/+$/, '');

  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /search',
    '',
    `Sitemap: ${siteUrl}/sitemap-index.xml`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
