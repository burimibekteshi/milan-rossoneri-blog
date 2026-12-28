#!/usr/bin/env node
/**
 * Automatically syncs completed 2026-27 AC Milan Serie A matches from
 * openfootball/football.json (CC0-1.0 public domain) into src/data/milan-2026-27.json.
 *
 * Designed to run hands-free on a schedule via GitHub Actions (free tier).
 * Preserves any manually logged scorers, cards, or fanNote on existing matches.
 */
import fs from 'node:fs';
import path from 'node:path';

const SEASON = '2026-27';
const FEED_URL = `https://raw.githubusercontent.com/openfootball/football.json/master/${SEASON}/it.1.json`;
const OUTPUT_PATH = path.resolve(process.cwd(), 'src', 'data', 'milan-2026-27.json');

const MILAN_ALIASES = new Set(['ac milan', 'milan', 'a.c. milan']);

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

async function main() {
  const existing = fs.existsSync(OUTPUT_PATH)
    ? JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf8'))
    : [];

  const merged = new Map();
  if (Array.isArray(existing)) {
    for (const row of existing) {
      merged.set(dedupeKey(row), row);
    }
  }

  let res;
  try {
    res = await fetch(FEED_URL, { headers: { Accept: 'application/json' } });
  } catch (err) {
    console.warn(`[sync-2026-27] Network unavailable (${err?.message || err}); keeping existing file.`);
    return;
  }

  if (!res.ok) {
    console.warn(`[sync-2026-27] OpenFootball ${SEASON} returned HTTP ${res.status}; keeping existing file.`);
    return;
  }

  const json = await res.json();
  const rawMatches = Array.isArray(json.matches) ? json.matches : [];
  let added = 0;
  let updated = 0;

  for (const m of rawMatches) {
    const team1 = typeof m.team1 === 'string' ? m.team1 : m.team1?.name;
    const team2 = typeof m.team2 === 'string' ? m.team2 : m.team2?.name;
    if (!team1 || !team2) continue;

    const milanHome = isMilan(team1);
    const milanAway = isMilan(team2);
    if (!milanHome && !milanAway) continue;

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

    const incoming = {
      id: `${date}-milan-vs-${opponentSlug}-${venue}`,
      slug: `${date}-milan-vs-${opponentSlug}`,
      season: SEASON,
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
        incoming.htMilan = htMilan;
        incoming.htOpp = htOpp;
      }
    }

    const key = dedupeKey(incoming);
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, incoming);
      added += 1;
    } else if (prev.source === 'manual') {
      // Preserve manual match data (scorers, cards, fanNote), only backfill missing HT/round
      const enriched = {
        ...incoming,
        ...prev,
        ...(prev.htMilan === undefined && incoming.htMilan !== undefined
          ? { htMilan: incoming.htMilan, htOpp: incoming.htOpp }
          : {}),
      };
      if (JSON.stringify(enriched) !== JSON.stringify(prev)) {
        merged.set(key, enriched);
        updated += 1;
      }
    } else if (JSON.stringify(incoming) !== JSON.stringify(prev)) {
      merged.set(key, incoming);
      updated += 1;
    }
  }

  const seenSlugs = new Set();
  const finalList = Array.from(merged.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((m) => {
      let slug = m.slug;
      if (seenSlugs.has(slug)) slug = `${m.slug}-${m.venue}`;
      seenSlugs.add(slug);
      return { ...m, slug };
    });

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(finalList, null, 2)}\n`, 'utf8');
  console.log(
    `[sync-2026-27] Complete: ${finalList.length} total ${SEASON} AC Milan matches (${added} added, ${updated} updated).`
  );
}

main().catch((err) => {
  console.error('[sync-2026-27] Fatal error:', err);
  process.exit(1);
});
