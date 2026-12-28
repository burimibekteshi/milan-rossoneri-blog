import type { APIRoute } from 'astro';
import { LEGAL_CONFIG } from '../config/legal';

export const GET: APIRoute = async () => {
  // Staging / .pages.dev protection: block all crawlers until SITE_PUBLIC_LAUNCH="true"
  if (LEGAL_CONFIG.isStagingNoIndex) {
    return new Response('User-agent: *\nDisallow: /\n', {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const siteUrl = LEGAL_CONFIG.siteUrl.replace(/\/+$/, '');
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
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
