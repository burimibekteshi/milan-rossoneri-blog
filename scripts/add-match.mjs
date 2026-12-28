#!/usr/bin/env node
/**
 * Interactive CLI to log a single 2026-27 AC Milan match into src/data/milan-2026-27.json.
 * Uses Node built-in readline/promises only (zero extra dependencies).
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const TARGET_PATH = path.resolve(process.cwd(), 'src', 'data', 'milan-2026-27.json');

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

function parseScorers(raw) {
  if (!raw.trim()) return undefined;
  // Format: "Leao 23 m; Pulisic 67p m; Lautaro 41 o"
  const parts = raw.split(';').map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const part of parts) {
    const tokens = part.split(/\s+/);
    const teamToken = (tokens.pop() || 'm').toLowerCase();
    const minToken = tokens.pop() || '';
    const player = tokens.join(' ').trim();
    const minMatch = minToken.match(/^(\d{1,3})(p|og)?$/i);
    if (!player || !minMatch) continue;
    const minute = Number(minMatch[1]);
    const flag = (minMatch[2] || '').toLowerCase();
    out.push({
      player,
      minute,
      team: teamToken.startsWith('o') ? 'opp' : 'milan',
      ...(flag === 'p' ? { isPenalty: true } : {}),
      ...(flag === 'og' ? { isOwnGoal: true } : {}),
    });
  }
  return out.length ? out.sort((a, b) => a.minute - b.minute) : undefined;
}

function parseCards(raw) {
  if (!raw.trim()) return undefined;
  // Format: "Theo 55 y m; Bastoni 78 r o"
  const parts = raw.split(';').map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const part of parts) {
    const tokens = part.split(/\s+/);
    const teamToken = (tokens.pop() || 'm').toLowerCase();
    const typeToken = (tokens.pop() || 'y').toLowerCase();
    const minToken = tokens.pop() || '';
    const player = tokens.join(' ').trim();
    const minute = Number(minToken);
    if (!player || !Number.isInteger(minute) || minute < 1 || minute > 130) continue;
    out.push({
      player,
      minute,
      type: typeToken.startsWith('r') ? 'red' : 'yellow',
      team: teamToken.startsWith('o') ? 'opp' : 'milan',
    });
  }
  return out.length ? out.sort((a, b) => a.minute - b.minute) : undefined;
}

async function main() {
  const rl = readline.createInterface({ input, output });
  try {
    console.log('\n=== Red & Black Report — Log 2026-27 AC Milan Match ===\n');
    const date = (await rl.question('Date (YYYY-MM-DD): ')).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error('Invalid date format. Expected YYYY-MM-DD.');
    }

    const competition = ((await rl.question('Competition [Serie A]: ')).trim()) || 'Serie A';
    const round = (await rl.question('Round (optional, e.g. Matchday 1): ')).trim();
    const opponent = (await rl.question('Opponent (e.g. Inter, Juventus, Napoli): ')).trim();
    if (!opponent) throw new Error('Opponent is required.');

    const venueRaw = ((await rl.question('Venue (home / away / neutral) [home]: ')).trim() || 'home').toLowerCase();
    if (!['home', 'away', 'neutral'].includes(venueRaw)) {
      throw new Error('Venue must be home, away, or neutral.');
    }

    const milanGoals = Number((await rl.question('AC Milan FT goals: ')).trim());
    const oppGoals = Number((await rl.question(`${opponent} FT goals: `)).trim());
    if (!Number.isInteger(milanGoals) || milanGoals < 0 || !Number.isInteger(oppGoals) || oppGoals < 0) {
      throw new Error('FT goals must be non-negative integers.');
    }

    const htRaw = (await rl.question('HT score as "milan-opp" (optional, Enter to skip): ')).trim();
    let htMilan;
    let htOpp;
    if (htRaw) {
      const m = htRaw.match(/^(\d+)\s*-\s*(\d+)$/);
      if (!m) throw new Error('HT score must look like 1-0');
      htMilan = Number(m[1]);
      htOpp = Number(m[2]);
    }

    const scorersRaw = await rl.question(
      'Scorers (optional — e.g. "Leao 23 m; Pulisic 67p m; Vlahovic 41 o"): '
    );
    const cardsRaw = await rl.question(
      'Cards (optional — e.g. "Fofana 54 y m; Bremer 82 r o"): '
    );
    const fanNote = (await rl.question('Fan note (optional 1-2 sentence takeaway): ')).trim();

    const opponentSlug = slugify(opponent);
    const record = {
      id: `${date}-milan-vs-${opponentSlug}-${venueRaw}`,
      slug: `${date}-milan-vs-${opponentSlug}`,
      season: '2026-27',
      date,
      competition,
      ...(round ? { round } : {}),
      opponent,
      opponentSlug,
      venue: venueRaw,
      milanGoals,
      oppGoals,
      ...(htMilan !== undefined && htOpp !== undefined ? { htMilan, htOpp } : {}),
      ...(parseScorers(scorersRaw) ? { scorers: parseScorers(scorersRaw) } : {}),
      ...(parseCards(cardsRaw) ? { cards: parseCards(cardsRaw) } : {}),
      ...(fanNote ? { fanNote } : {}),
      source: 'manual',
    };

    const existing = fs.existsSync(TARGET_PATH)
      ? JSON.parse(fs.readFileSync(TARGET_PATH, 'utf8'))
      : [];

    const dup = existing.find(
      (m) => m.date === record.date && m.opponent.toLowerCase() === record.opponent.toLowerCase() && m.venue === record.venue
    );
    if (dup) {
      throw new Error(`Duplicate match already exists for ${record.date} vs ${record.opponent} (${record.venue}).`);
    }

    existing.push(record);
    existing.sort((a, b) => b.date.localeCompare(a.date));
    fs.writeFileSync(TARGET_PATH, `${JSON.stringify(existing, null, 2)}\n`, 'utf8');

    console.log(`\nSaved match: ${record.date} AC Milan ${record.milanGoals}-${record.oppGoals} ${record.opponent} (${record.venue})`);
    console.log('Next: run "npm run validate && npm run build" or git commit & push to publish on Cloudflare Pages.\n');
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error('\n[add-match] Error:', err.message || err);
  process.exit(1);
});
