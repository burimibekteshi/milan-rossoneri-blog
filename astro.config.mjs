// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

/**
 * Domain & staging configuration:
 * Set PUBLIC_SITE_URL="https://<your-clean-custom-domain>" and SITE_PUBLIC_LAUNCH="true"
 * in Cloudflare Pages Environment Variables ONLY after attaching your final custom domain
 * (avoid club/stadium terms such as "milan", "acm", "rossoneri", "sansiro", or "1899").
 */
const SITE_URL = (
  process.env.PUBLIC_SITE_URL ||
  process.env.SITE_URL ||
  'https://milan-rossoneri-blog.pages.dev'
).replace(/\/+$/, '');

export default defineConfig({
  site: SITE_URL,
  output: 'static',
  compressHTML: true,
  build: {
    inlineStylesheets: 'auto',
  },
  integrations: [
    sitemap({
      filter: (page) =>
        !page.includes('/admin') &&
        !page.includes('/search') &&
        !page.includes('/404'),
      changefreq: 'weekly',
      priority: 0.7,
      lastmod: new Date(),
      serialize(item) {
        if (item.url === `${SITE_URL}/` || item.url === SITE_URL) {
          item.priority = 1.0;
          item.changefreq = 'daily';
        } else if (
          item.url.includes('/blog/') ||
          item.url.includes('/shop/') ||
          item.url.includes('/stats') ||
          item.url.includes('/matches/') ||
          item.url.includes('/opponents/')
        ) {
          item.priority = 0.85;
          item.changefreq = 'weekly';
        }
        return item;
      },
    }),
  ],
});
