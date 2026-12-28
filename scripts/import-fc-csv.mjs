#!/usr/bin/env node
/**
 * Optional CC BY 4.0 importer for Football Charts Zenodo dataset
 * (DOI: 10.5281/zenodo.22295583 — https://www.football-charts.com/dataset).
 *
 * Place the downloaded CSV at: scripts/raw/football-charts-open.csv
 * Run: npm run import:fc-csv
 *
 * Dynamically inspects CSV headers, extracts AC Milan rows with half-time scores
 * and goal minutes (when present), merges/enriches src/data/milan-historical.json
 * without creating duplicates, and sets source: "football-charts" so the CC BY 4.0
 * attribution renders automatically in the footer & data pages.
 */
import fs from 'node:fs';
import path from 'node:path';

const CSV_PATH = path.resolve(process.cwd(), 'scripts', 'raw', 'football-charts-open.csv');
const HISTORICAL_PATH = path.resolve(process.cwd(), 'src', 'data', 'milan-historical.json');

const MILAN_ALIASES = new Set(['ac milan', 'milan', 'a.c. milan']);

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function findCol(headers, candidates) {
  const lower = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  for (const cand of candidates) {
    const norm = cand.toLowerCase().replace(/[^a-z0-9]/g, '');
    const idx = lower.indexOf(norm);
    if (idx !== -1) return idx;
  }
  return -1;
}

function isMilan(name) {
  return MILAN_ALIASES.has(String(name || '').trim().toLowerCase());
}

function normalizeDate(raw) {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slash) {
    const d = slash[1].padStart(2, '0');
    const m = slash[2].padStart(2, '0');
    const y = slash[3].length === 2 ? `20${slash[3]}` : slash[3];
    return `${y}-${m}-${d}`;
  }
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})T/);
  if (iso) return iso[1];
  return null;
}

function inferSeason(dateStr) {
  const [yStr, mStr] = dateStr.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const startYear = m >= 7 ? y : y - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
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

function parseMinutesList(raw, team) {
  if (!raw) return [];
  const cleaned = String(raw).replace(/^\[|\]$/g, '').trim();
  if (!cleaned) return [];
  const tokens = cleaned.split(/[;|,\s]+/).filter(Boolean);
  const scorers = [];
  for (const tok of tokens) {
    const match = tok.match(/^(\d{1,3})(?:\+(\d{1,2}))?(p|og)?$/i);
    if (!match) continue;
    const baseMin = Number(match[1]);
    const extra = match[2] ? Number(match[2]) : 0;
    const minute = Math.min(120, Math.max(1, baseMin + extra));
    const flag = (match[3] || '').toLowerCase();
    scorers.push({
      player: team === 'milan' ? 'AC Milan' : 'Opponent',
      minute,
      team,
      ...(flag === 'p' ? { isPenalty: true } : {}),
      ...(flag === 'og' ? { isOwnGoal: true } : {}),
    });
  }
  return scorers;
}

function main() {
  if (!fs.existsSync(CSV_PATH)) {
    console.log(
      '[import-fc-csv] Optional file scripts/raw/football-charts-open.csv not found. Skipping (no changes made).'
    );
    return;
  }

  const rawText = fs.readFileSync(CSV_PATH, 'utf8').replace(/^\uFEFF/, '');
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    console.warn('[import-fc-csv] CSV appears empty.');
    return;
  }

  const headers = parseCsvLine(lines[0]);
  console.log('[import-fc-csv] Detected CSV headers:', headers.join(', '));

  const colDate = findCol(headers, ['date', 'match_date', 'matchdate', 'kickoff_date']);
  const colHome = findCol(headers, ['home_team', 'hometeam', 'home', 'team1']);
  const colAway = findCol(headers, ['away_team', 'awayteam', 'away', 'team2']);
  const colFthg = findCol(headers, ['fthg', 'home_goals', 'homegoals', 'home_score', 'hg']);
  const colFtag = findCol(headers, ['ftag', 'away_goals', 'awaygoals', 'away_score', 'ag']);
  const colHthg = findCol(headers, ['hthg', 'ht_home', 'ht_home_goals', 'half_time_home']);
  const colHtag = findCol(headers, ['htag', 'ht_away', 'ht_away_goals', 'half_time_away']);
  const colHomeMins = findCol(headers, ['home_goal_minutes', 'home_minutes', 'h_goal_mins', 'goal_minutes_home']);
  const colAwayMins = findCol(headers, ['away_goal_minutes', 'away_minutes', 'a_goal_mins', 'goal_minutes_away']);
  const colComp = findCol(headers, ['competition', 'league', 'division']);

  if (colDate === -1 || colHome === -1 || colAway === -1 || colFthg === -1 || colFtag === -1) {
    console.error('[import-fc-csv] Could not identify required date/team/score columns in CSV.');
    process.exit(1);
  }

  const existing = fs.existsSync(HISTORICAL_PATH)
    ? JSON.parse(fs.readFileSync(HISTORICAL_PATH, 'utf8'))
    : [];

  const byDateVenue = new Map();
  for (const m of existing) {
    byDateVenue.set(`${m.date}::${m.venue}`, m);
  }

  let enrichedCount = 0;
  let addedCount = 0;

  for (let i = 1; i < lines.length; i++) {
    const row = parseCsvLine(lines[i]);
    const homeTeam = row[colHome];
    const awayTeam = row[colAway];
    const milanHome = isMilan(homeTeam);
    const milanAway = isMilan(awayTeam);
    if (!milanHome && !milanAway) continue;

    const date = normalizeDate(row[colDate]);
    if (!date) continue;

    const fthg = Number(row[colFthg]);
    const ftag = Number(row[colFtag]);
    if (!Number.isInteger(fthg) || !Number.isInteger(ftag) || fthg < 0 || ftag < 0) continue;

    const venue = milanHome ? 'home' : 'away';
    const milanGoals = milanHome ? fthg : ftag;
    const oppGoals = milanHome ? ftag : fthg;

    const htMilan =
      colHthg !== -1 && colHtag !== -1 && row[colHthg] !== '' && row[colHtag] !== ''
        ? Number(milanHome ? row[colHthg] : row[colHtag])
        : undefined;
    const htOpp =
      colHthg !== -1 && colHtag !== -1 && row[colHthg] !== '' && row[colHtag] !== ''
        ? Number(milanHome ? row[colHtag] : row[colHthg])
        : undefined;

    const milanMins =
      colHomeMins !== -1 && colAwayMins !== -1
        ? parseMinutesList(milanHome ? row[colHomeMins] : row[colAwayMins], 'milan')
        : [];
    const oppMins =
      colHomeMins !== -1 && colAwayMins !== -1
        ? parseMinutesList(milanHome ? row[colAwayMins] : row[colHomeMins], 'opp')
        : [];
    const scorers = [...milanMins, ...oppMins].sort((a, b) => a.minute - b.minute);

    const key = `${date}::${venue}`;
    const target = byDateVenue.get(key);

    if (target) {
      if (Number.isInteger(htMilan) && Number.isInteger(htOpp) && htMilan <= milanGoals && htOpp <= oppGoals) {
        target.htMilan = htMilan;
        target.htOpp = htOpp;
      }
      if (scorers.length > 0) {
        target.scorers = scorers;
      }
      target.source = 'football-charts';
      enrichedCount += 1;
    } else {
      const opponent = String(milanHome ? awayTeam : homeTeam).trim();
      const opponentSlug = slugify(opponent);
      const created = {
        id: `${date}-milan-vs-${opponentSlug}-${venue}`,
        slug: `${date}-milan-vs-${opponentSlug}`,
        season: inferSeason(date),
        date,
        competition: colComp !== -1 && row[colComp] ? row[colComp] : 'Serie A',
        opponent,
        opponentSlug,
        venue,
        milanGoals,
        oppGoals,
        ...(Number.isInteger(htMilan) && Number.isInteger(htOpp) && htMilan <= milanGoals && htOpp <= oppGoals
          ? { htMilan, htOpp }
          : {}),
        ...(scorers.length > 0 ? { scorers } : {}),
        source: 'football-charts',
      };
      byDateVenue.set(key, created);
      addedCount += 1;
    }
  }

  const finalList = Array.from(byDateVenue.values()).sort((a, b) => b.date.localeCompare(a.date));
  fs.writeFileSync(HISTORICAL_PATH, `${JSON.stringify(finalList, null, 2)}\n`, 'utf8');
  console.log(
    `[import-fc-csv] Complete: enriched ${enrichedCount} matches, added ${addedCount} new matches (CC BY 4.0 credit will now display automatically).`
  );
}

main();
