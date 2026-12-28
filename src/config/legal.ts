import { hasFootballChartsCredit } from '../lib/milanData';

/**
 * Centralized legal, compliance, domain, and feature-flag configuration for Red & Black Report.
 *
 * PRE-LAUNCH CHECKLIST:
 * 1. Replace every [PLACEHOLDER] token below with your real operator and contact details.
 * 2. Attach a clean custom domain (avoiding terms like "milan", "acm", "rossoneri", "sansiro",
 *    or "1899") and set:
 *      PUBLIC_SITE_URL="https://<your-new-domain>"
 *      SITE_PUBLIC_LAUNCH="true"
 *    in Cloudflare Pages -> Settings -> Environment Variables.
 * 3. Before enabling personalized Google AdSense ads in the EEA, UK, or Switzerland,
 *    replace or wrap CookieConsent.astro with a Google-certified IAB TCF CMP + Consent Mode v2.
 */

const rawEnvUrl =
  (typeof process !== 'undefined' && (process.env.PUBLIC_SITE_URL || process.env.SITE_URL)) ||
  (typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_SITE_URL) ||
  '';

const rawLaunchFlag =
  (typeof process !== 'undefined' && process.env.SITE_PUBLIC_LAUNCH) ||
  (typeof import.meta !== 'undefined' && import.meta.env?.SITE_PUBLIC_LAUNCH) ||
  'false';

const normalizedSiteUrl = (rawEnvUrl || 'https://milan-rossoneri-blog.pages.dev').replace(/\/+$/, '');
const isPagesDevHost = /\.pages\.dev(?:\/|$)/i.test(normalizedSiteUrl);
const isProductionLaunch =
  String(rawLaunchFlag).trim().toLowerCase() === 'true' &&
  Boolean(rawEnvUrl) &&
  !isPagesDevHost;

export const LEGAL_CONFIG = {
  brandName: 'Red & Black Report',
  tagline: 'Independent AC Milan Fan Hub • Stats, Tactics & Match Reports',
  siteDescription:
    'Independent English-language AC Milan fan publication featuring deterministic Serie A statistics, algorithmic match reports, opponent head-to-head archives, and tactical analysis.',

  // Dynamic domain & staging isolation
  siteUrl: normalizedSiteUrl,
  isProductionLaunch,
  /** True while staging or on any *.pages.dev host — forces noindex & blocking robots.txt */
  isStagingNoIndex: !isProductionLaunch || isPagesDevHost,
  /** Displayed inside legal templates so staging .pages.dev URLs never leak into policy copy */
  legalDomainDisplay: isProductionLaunch
    ? normalizedSiteUrl.replace(/^https?:\/\//, '')
    : '[FINAL_CUSTOM_DOMAIN]',

  // Explicit operator placeholders — fill in before public launch
  operatorName: '[OPERATOR_NAME_OR_ENTITY]',
  contactEmail: '[CONTACT_EMAIL]',
  privacyEmail: '[PRIVACY_EMAIL]',
  dmcaEmail: '[DMCA_EMAIL]',
  jurisdiction: '[COUNTRY_OR_JURISDICTION]',
  physicalAddress: '[PHYSICAL_ADDRESS_IF_REQUIRED_BY_LAW]',
  lastUpdated: '[LAST_UPDATED_DATE]',

  // Real social profile URLs ONLY (leave empty until real accounts exist; JSON-LD omits empty values)
  socialLinks: {
    x: '',
    instagram: '',
    youtube: '',
  },

  unofficialDisclaimer:
    'Independent English-language AC Milan fan publication. Not affiliated with, endorsed by, sponsored by, or officially connected to A.C. Milan S.p.A., Lega Serie A, or Puma. Club names and references are used strictly for factual commentary, historical context, and independent reporting.',

  copyrightNotice:
    'Original site content, code, and graphics belong to Red & Black Report. All third-party trademarks remain the property of their respective owners.',

  // Feature flags (strict opt-in defaults)
  adsenseEnabled: false,
  analyticsEnabled: false,
  affiliateEnabled: true,

  // Open-data licensing flags & credits
  get hasFootballChartsCsv(): boolean {
    return hasFootballChartsCredit();
  },
  openFootballCredit:
    'Historical Serie A match results: openfootball/football.json (CC0-1.0 Public Domain).',
  footballChartsCredit:
    'Data: Football Charts (https://www.football-charts.com/dataset, DOI: 10.5281/zenodo.22295583) — CC BY 4.0. Changes made: filtered to AC Milan matches and aggregated into charts and match summaries.',
} as const;

export function getRealSocialUrls(): string[] {
  const roots = new Set([
    'https://x.com',
    'https://x.com/',
    'https://twitter.com',
    'https://twitter.com/',
    'https://instagram.com',
    'https://instagram.com/',
    'https://youtube.com',
    'https://youtube.com/',
  ]);
  return Object.values(LEGAL_CONFIG.socialLinks)
    .map((u) => u.trim())
    .filter((u) => u.length > 0 && !roots.has(u.toLowerCase()));
}
