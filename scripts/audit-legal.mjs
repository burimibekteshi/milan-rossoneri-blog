#!/usr/bin/env node
/**
 * Read-only legal, IP, privacy, and compliance audit script for Red & Black Report.
 * Scans src/ and public/ for:
 *  1. Repealed EU ODR links (ec.europa.eu/consumers/odr)
 *  2. Hardcoded milan-rossoneri-blog.pages.dev URLs outside env fallbacks
 *  3. Prohibited club/stadium/slogan terms inside shop/product data, styles, or brand files
 *  4. Commercial/affiliate links missing rel="sponsored"
 *  5. Generic root social URLs (https://x.com, https://instagram.com, https://youtube.com)
 *  6. Unverified raster images or external stock hotlinks in src/ or public/
 *  7. Missing legal/trust pages or missing footer links to all 8 required routes
 *  8. Unreplaced [PLACEHOLDER] tokens (reported as pre-launch warnings without failing dev)
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const PUBLIC_DIR = path.join(ROOT, 'public');

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

const textExts = new Set(['.astro', '.ts', '.tsx', '.js', '.mjs', '.css', '.md', '.mdx', '.json', '.html', '.svg']);
const rasterExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);

const srcFiles = walkFiles(SRC_DIR);
const publicFiles = walkFiles(PUBLIC_DIR);
const allFiles = [...srcFiles, ...publicFiles];

const errors = [];
const warnings = [];
const placeholdersFound = new Map();

const PROHIBITED_SHOP_RE =
  /\b(AC\s*Milan|A\.C\.\s*Milan|ACM|Rossoneri|San\s*Siro|Casa\s*Milan|Curva\s*Sud|Scudetto|Diavolo|La\s*Scala\s*del\s*Calcio|1899)\b/i;

const GENERIC_SOCIAL_RE = /['"`](https?:\/\/(?:x|twitter|instagram|youtube)\.com\/?)['"`]/i;
const COMMERCIAL_HOST_RE = /href=["'](https?:\/\/(?:[^"']*\.)?(?:amazon\.|redbubble\.|prodirectsport\.|printify\.|printful\.|payhip\.|gumroad\.)[^"']*)["']/gi;
const STOCK_HOTLINK_RE = /https?:\/\/(?:[^"'\\s]*\.)?(?:gettyimages|alamy|shutterstock|reuters|istockphoto)\./i;

// 1-6. File-by-file scan
for (const file of allFiles) {
  const rel = path.relative(ROOT, file);
  const ext = path.extname(file).toLowerCase();

  // Check for unverified raster media files
  if (rasterExts.has(ext)) {
    errors.push(`[UNVERIFIED_MEDIA] Raster image present in repo: ${rel}`);
    continue;
  }

  if (!textExts.has(ext)) continue;
  const content = fs.readFileSync(file, 'utf8');

  // 1. Repealed EU ODR link
  if (/ec\.europa\.eu\/consumers\/odr/i.test(content)) {
    errors.push(`[REPEALED_EU_ODR] Found repealed EU ODR reference in ${rel}`);
  }

  // 2. Hardcoded staging .pages.dev URL outside src/config/legal.ts fallback
  if (rel !== 'src/config/legal.ts' && /milan-rossoneri-blog\.pages\.dev/i.test(content)) {
    errors.push(`[HARDCODED_STAGING_URL] Hardcoded milan-rossoneri-blog.pages.dev in ${rel}`);
  }

  // 3. Prohibited club/stadium/slogan terms in shop, styles, or seed data
  const isShopOrBrandFile =
    rel.startsWith('src/pages/shop/') ||
    rel === 'src/data/shopPreview.ts' ||
    rel === 'src/data/seed.ts' ||
    rel === 'src/components/ProductCard.astro' ||
    rel.startsWith('src/styles/');

  if (isShopOrBrandFile && PROHIBITED_SHOP_RE.test(content)) {
    const match = content.match(PROHIBITED_SHOP_RE);
    errors.push(`[SHOP_OR_BRAND_IP] Prohibited term "${match[0]}" found in ${rel}`);
  }

  // Check prohibited slogan anywhere in src/
  if (/LA\s+SCALA\s+DEL\s+CALCIO/i.test(content)) {
    errors.push(`[STADIUM_SLOGAN] Prohibited stadium slogan found in ${rel}`);
  }

  // 4. Commercial/affiliate links missing rel="sponsored"
  const anchorTagRe = /<a\b[^>]*>/gi;
  const anchors = content.match(anchorTagRe) || [];
  for (const tag of anchors) {
    if (COMMERCIAL_HOST_RE.test(tag)) {
      COMMERCIAL_HOST_RE.lastIndex = 0;
      if (!/rel=["'][^"']*\bsponsored\b[^"']*["']/i.test(tag)) {
        errors.push(`[MISSING_REL_SPONSORED] Commercial/affiliate <a> missing rel="sponsored" in ${rel}`);
      }
    }
    COMMERCIAL_HOST_RE.lastIndex = 0;
  }

  // 5. Generic root social URLs (skip legal.ts filter set)
  if (rel !== 'src/config/legal.ts' && GENERIC_SOCIAL_RE.test(content)) {
    const m = content.match(GENERIC_SOCIAL_RE);
    errors.push(`[GENERIC_SOCIAL_URL] Generic root social URL ${m[1]} found in ${rel}`);
  }

  // 6. External stock photo hotlinks
  if (STOCK_HOTLINK_RE.test(content)) {
    errors.push(`[EXTERNAL_STOCK_HOTLINK] Unverified stock image host referenced in ${rel}`);
  }

  // 8. Collect [PLACEHOLDER] tokens in src/config/legal.ts
  if (rel === 'src/config/legal.ts') {
    const tokens = content.match(/\[[A-Z0-9_]{4,}\]/g) || [];
    for (const tok of tokens) {
      if (tok === '[PLACEHOLDER]') continue;
      placeholdersFound.set(tok, (placeholdersFound.get(tok) || 0) + 1);
    }
  }
}

// 7. Verify all 8 required legal/trust pages exist and are linked in Footer.astro
const REQUIRED_LEGAL_ROUTES = [
  'disclaimer',
  'affiliate-disclosure',
  'privacy-policy',
  'terms',
  'refunds-shipping',
  'copyright-dmca',
  'about',
  'contact',
];

const footerPath = path.join(SRC_DIR, 'components', 'Footer.astro');
const footerText = fs.existsSync(footerPath) ? fs.readFileSync(footerPath, 'utf8') : '';

for (const route of REQUIRED_LEGAL_ROUTES) {
  const pageFile = path.join(SRC_DIR, 'pages', route, 'index.astro');
  if (!fs.existsSync(pageFile)) {
    errors.push(`[MISSING_LEGAL_PAGE] Required route missing: src/pages/${route}/index.astro`);
  }
  if (!footerText.includes(`href="/${route}/"`) && !footerText.includes(`href="/${route}"`)) {
    errors.push(`[MISSING_FOOTER_LINK] Footer.astro missing link to /${route}/`);
  }
}

if (!footerText.includes('open-cookie-settings')) {
  errors.push('[MISSING_COOKIE_TRIGGER] Footer.astro missing Cookie Settings trigger (#open-cookie-settings)');
}

// Print report
console.log('\n=== Red & Black Report — Legal & IP Compliance Audit ===');
if (errors.length === 0) {
  console.log('PASS: 0 compliance errors found across src/ and public/.');
} else {
  console.error(`FAIL: ${errors.length} compliance error(s) found:`);
  for (const err of errors) console.error(`  - ${err}`);
}

if (placeholdersFound.size > 0) {
  console.log('\nPre-Launch Checklist — Unreplaced [PLACEHOLDER] tokens in src/config/legal.ts:');
  for (const [tok] of placeholdersFound.entries()) {
    console.log(`  - ${tok}`);
  }
  warnings.push(`${placeholdersFound.size} pre-launch placeholder token(s) remain in src/config/legal.ts`);
}

if (warnings.length > 0) {
  console.log(`\nWarnings (${warnings.length}): ${warnings.join('; ')} (non-blocking for local dev/staging).`);
}
console.log('');

if (errors.length > 0) {
  process.exit(1);
}
