#!/usr/bin/env node
/**
 * Imports historical AC Milan Serie A matches from openfootball/football.json (CC0-1.0).
 * Filters strictly to AC Milan matches, normalizes opponent names, deduplicates by
 * (date, normalizedOpponent, venue), and writes src/data/milan-historical.json.
 *
 * Does NOT fetch 2026-27 (volunteer-maintained / potentially stale).
 */
import fs from 'node:fs';
import path from 'node:path';

const SEASONS = ['2025-26', '2024-25', '2023-24', '2022-23', '2021-22'];
const BASE_URL = 'https://raw.githubusercontent.com/openfootball/football.json/master';
const OUTPUT_PATH = path.resolve(process.cwd(), 'src', 'data', 'milan-historical.json');

const MILAN_ALIASES = new Set(['ac milan', 'milan', 'a.c. milan']);

/**
 * Canonical opponent display names so H2H aggregates stay unified across seasons
 * regardless of legal suffixes in raw data.
 */
const OPPONENT_MAP = new Map([
  ['fc internazionale milano', 'Inter'],
  ['inter milan', 'Inter'],
  ['internazionale', 'Inter'],
  ['inter', 'Inter'],
  ['juventus fc', 'Juventus'],
  ['juventus', 'Juventus'],
  ['ssc napoli', 'Napoli'],
  ['napoli', 'Napoli'],
  ['as roma', 'Roma'],
  ['roma', 'Roma'],
  ['ss lazio', 'Lazio'],
  ['lazio', 'Lazio'],
  ['atalanta bc', 'Atalanta'],
  ['atalanta', 'Atalanta'],
  ['acf fiorentina', 'Fiorentina'],
  ['fiorentina', 'Fiorentina'],
  ['bologna fc 1909', 'Bologna'],
  ['bologna fc', 'Bologna'],
  ['bologna', 'Bologna'],
  ['torino fc', 'Torino'],
  ['torino', 'Torino'],
  ['udinese calcio', 'Udinese'],
  ['udinese', 'Udinese'],
  ['genoa cfc', 'Genoa'],
  ['genoa', 'Genoa'],
  ['uc sampdoria', 'Sampdoria'],
  ['sampdoria', 'Sampdoria'],
  ['us sassuolo calcio', 'Sassuolo'],
  ['sassuolo', 'Sassuolo'],
  ['hellas verona fc', 'Hellas Verona'],
  ['hellas verona', 'Hellas Verona'],
  ['verona', 'Hellas Verona'],
  ['cagliari calcio', 'Cagliari'],
  ['cagliari', 'Cagliari'],
  ['empoli fc', 'Empoli'],
  ['empoli', 'Empoli'],
  ['us lecce', 'Lecce'],
  ['lecce', 'Lecce'],
  ['ac monza', 'Monza'],
  ['monza', 'Monza'],
  ['parma calcio 1913', 'Parma'],
  ['parma', 'Parma'],
  ['como 1907', 'Como'],
  ['como', 'Como'],
  ['venezia fc', 'Venezia'],
  ['venezia', 'Venezia'],
  ['spezia calcio', 'Spezia'],
  ['spezia', 'Spezia'],
  ['us salernitana 1919', 'Salernitana'],
  ['salernitana', 'Salernitana'],
  ['us cremonese', 'Cremonese'],
  ['cremonese', 'Cremonese'],
  ['frosinone calcio', 'Frosinone'],
  ['frosinone', 'Frosinone'],
  ['pisa sc', 'Pisa'],
  ['pisa', 'Pisa'],
]);

function isMilan(rawName) {
  return MILAN_ALIASES.has(String(rawName || '').trim().toLowerCase());
}

function normalizeOpponent(rawName) {
  const cleaned = String(rawName || '').trim();
  const key = cleaned.toLowerCase();
  if (OPPONENT_MAP.has(key)) return OPPONENT_MAP.get(key);
  return cleaned
    .replace(/\b(FC|AC|AS|SS|SSC|ACF|CFC|BC|UC|US|SC)\b/gi, '')
    .replace(/\b19\d{2}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function dedupeKey(match) {
  return `${match.date}::${match.opponent.toLowerCase()}::${match.venue}`;
}

async function fetchSeason(season) {
  const url = `${BASE_URL}/${season}/it.1.json`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    console.warn(`[import-openfootball] Season ${season} unavailable (HTTP ${res.status}), skipping.`);
    return [];
  }
  const json = await res.json();
  const rawMatches = Array.isArray(json.matches) ? json.matches : [];
  const extracted = [];

  for (const m of rawMatches) {
    const team1 = typeof m.team1 === 'string' ? m.team1 : m.team1?.name;
    const team2 = typeof m.team2 === 'string' ? m.team2 : m.team2?.name;
    if (!team1 || !team2) continue;

    const milanHome = isMilan(team1);
    const milanAway = isMilan(team2);
    if (!milanHome && !milanAway) continue;

    // Only import completed fixtures with valid integer full-time scores
    const ft = m.score?.ft;
    if (
      !Array.isArray(ft) ||
      ft.length !== 2 ||
      !Number.isInteger(ft[0]) ||
      !Number.isInteger(ft[1]) ||
      ft[0] < 0 ||
      ft[1] < 0
    ) {
      continue;
    }

    const date = String(m.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;

    const venue = milanHome ? 'home' : 'away';
    const opponent = normalizeOpponent(milanHome ? team2 : team1);
    const opponentSlug = slugify(opponent);
    const milanGoals = milanHome ? ft[0] : ft[1];
    const oppGoals = milanHome ? ft[1] : ft[0];

    const record = {
      id: `${date}-milan-vs-${opponentSlug}-${venue}`,
      slug: `${date}-milan-vs-${opponentSlug}`,
      season,
      date,
      competition: 'Serie A',
      ...(m.round ? { round: String(m.round).trim() } : {}),
      opponent,
      opponentSlug,
      venue,
      milanGoals,
      oppGoals,
      source: 'openfootball',
    };

    const ht = m.score?.ht;
    if (
      Array.isArray(ht) &&
      ht.length === 2 &&
      Number.isInteger(ht[0]) &&
      Number.isInteger(ht[1]) &&
      ht[0] >= 0 &&
      ht[1] >= 0
    ) {
      const htMilan = milanHome ? ht[0] : ht[1];
      const htOpp = milanHome ? ht[1] : ht[0];
      if (htMilan <= milanGoals && htOpp <= oppGoals) {
        record.htMilan = htMilan;
        record.htOpp = htOpp;
      }
    }

    extracted.push(record);
  }

  return extracted;
}

async function main() {
  const existing = fs.existsSync(OUTPUT_PATH)
    ? JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf8'))
    : [];

  // Preserve any existing football-charts enriched fields (e.g. scorers/ht) if re-running
  const existingByKey = new Map();
  if (Array.isArray(existing)) {
    for (const row of existing) {
      existingByKey.set(dedupeKey(row), row);
    }
  }

  const fetchedAll = [];
  let fetchedSeasons = 0;

  for (const season of SEASONS) {
    try {
      const rows = await fetchSeason(season);
      if (rows.length > 0) {
        fetchedSeasons += 1;
        console.log(`[import-openfootball] ${season}: imported ${rows.length} AC Milan matches`);
        fetchedAll.push(...rows);
      }
    } catch (err) {
      console.warn(`[import-openfootball] Network error for ${season}: ${err?.message || err}`);
    }
  }

  if (fetchedAll.length === 0) {
    if (Array.isArray(existing) && existing.length > 0) {
      console.warn(
        `[import-openfootball] Offline or no matches fetched; keeping existing ${existing.length} matches in ${OUTPUT_PATH}.`
      );
      return;
    }
    fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
    fs.writeFileSync(OUTPUT_PATH, '[]\n', 'utf8');
    console.warn('[import-openfootball] Offline fallback: wrote empty src/data/milan-historical.json');
    return;
  }

  const mergedMap = new Map();
  for (const row of fetchedAll) {
    const key = dedupeKey(row);
    const prev = existingByKey.get(key);
    if (prev && prev.source === 'football-charts') {
      // Keep richer Football Charts record (goal minutes / HT) without duplicating
      mergedMap.set(key, { ...row, ...prev });
    } else {
      mergedMap.set(key, row);
    }
  }

  // Ensure unique slugs
  const seenSlugs = new Set();
  const finalList = Array.from(mergedMap.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((m) => {
      let slug = m.slug;
      if (seenSlugs.has(slug)) {
        slug = `${m.slug}-${m.venue}`;
      }
      seenSlugs.add(slug);
      return { ...m, slug };
    });

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(finalList, null, 2)}\n`, 'utf8');
  console.log(
    `[import-openfootball] Wrote ${finalList.length} deduplicated AC Milan matches across ${fetchedSeasons} seasons to src/data/milan-historical.json`
  );
}

main().catch((err) => {
  console.error('[import-openfootball] Fatal error:', err);
  process.exit(1);
});
