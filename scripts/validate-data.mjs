#!/usr/bin/env node
/**
 * Validates AC Milan match datasets (milan-historical.json and milan-2026-27.json)
 * before Astro build. Fails fast with exit code 1 on any corrupt data, duplicate
 * (date, opponent, venue), invalid slug, or impossible score.
 */
import fs from 'node:fs';
import path from 'node:path';

const FILES = [
  path.resolve(process.cwd(), 'src', 'data', 'milan-historical.json'),
  path.resolve(process.cwd(), 'src', 'data', 'milan-2026-27.json'),
];

const VALID_VENUES = new Set(['home', 'away', 'neutral']);
const VALID_SOURCES = new Set(['openfootball', 'football-charts', 'manual']);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const errors = [];
const seenKeys = new Set();
const seenSlugs = new Set();
let totalMatches = 0;

for (const filePath of FILES) {
  const rel = path.relative(process.cwd(), filePath);
  if (!fs.existsSync(filePath)) {
    errors.push(`${rel}: file does not exist`);
    continue;
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    errors.push(`${rel}: invalid JSON (${err.message})`);
    continue;
  }

  if (!Array.isArray(parsed)) {
    errors.push(`${rel}: root value must be a JSON array`);
    continue;
  }

  parsed.forEach((m, idx) => {
    const loc = `${rel}[${idx}]`;
    totalMatches += 1;

    if (!m || typeof m !== 'object') {
      errors.push(`${loc}: entry must be an object`);
      return;
    }

    if (typeof m.id !== 'string' || !m.id.trim()) errors.push(`${loc}: missing string id`);
    if (typeof m.slug !== 'string' || !SLUG_RE.test(m.slug)) {
      errors.push(`${loc}: invalid slug "${m.slug}"`);
    } else if (seenSlugs.has(m.slug)) {
      errors.push(`${loc}: duplicate slug "${m.slug}"`);
    } else {
      seenSlugs.add(m.slug);
    }

    if (typeof m.season !== 'string' || !/^\d{4}-\d{2}$/.test(m.season)) {
      errors.push(`${loc}: invalid season "${m.season}" (expected YYYY-YY)`);
    }

    if (typeof m.date !== 'string' || !DATE_RE.test(m.date) || Number.isNaN(Date.parse(m.date))) {
      errors.push(`${loc}: invalid date "${m.date}"`);
    }

    if (typeof m.competition !== 'string' || !m.competition.trim()) {
      errors.push(`${loc}: missing competition`);
    }

    if (typeof m.opponent !== 'string' || !m.opponent.trim()) {
      errors.push(`${loc}: missing opponent`);
    }
    if (typeof m.opponentSlug !== 'string' || !SLUG_RE.test(m.opponentSlug)) {
      errors.push(`${loc}: invalid opponentSlug "${m.opponentSlug}"`);
    }

    if (!VALID_VENUES.has(m.venue)) {
      errors.push(`${loc}: invalid venue "${m.venue}"`);
    }

    if (!Number.isInteger(m.milanGoals) || m.milanGoals < 0 || m.milanGoals > 30) {
      errors.push(`${loc}: invalid milanGoals "${m.milanGoals}"`);
    }
    if (!Number.isInteger(m.oppGoals) || m.oppGoals < 0 || m.oppGoals > 30) {
      errors.push(`${loc}: invalid oppGoals "${m.oppGoals}"`);
    }

    if (m.htMilan !== undefined || m.htOpp !== undefined) {
      if (!Number.isInteger(m.htMilan) || m.htMilan < 0 || m.htMilan > m.milanGoals) {
        errors.push(`${loc}: invalid htMilan "${m.htMilan}" (FT=${m.milanGoals})`);
      }
      if (!Number.isInteger(m.htOpp) || m.htOpp < 0 || m.htOpp > m.oppGoals) {
        errors.push(`${loc}: invalid htOpp "${m.htOpp}" (FT=${m.oppGoals})`);
      }
    }

    if (!VALID_SOURCES.has(m.source)) {
      errors.push(`${loc}: invalid source "${m.source}"`);
    }

    if (m.scorers !== undefined) {
      if (!Array.isArray(m.scorers)) {
        errors.push(`${loc}: scorers must be an array`);
      } else {
        m.scorers.forEach((s, si) => {
          if (typeof s.player !== 'string' || !s.player.trim()) {
            errors.push(`${loc}.scorers[${si}]: missing player`);
          }
          if (!Number.isInteger(s.minute) || s.minute < 1 || s.minute > 130) {
            errors.push(`${loc}.scorers[${si}]: invalid minute ${s.minute}`);
          }
          if (s.team !== 'milan' && s.team !== 'opp') {
            errors.push(`${loc}.scorers[${si}]: invalid team ${s.team}`);
          }
        });
      }
    }

    if (m.cards !== undefined) {
      if (!Array.isArray(m.cards)) {
        errors.push(`${loc}: cards must be an array`);
      } else {
        m.cards.forEach((c, ci) => {
          if (typeof c.player !== 'string' || !c.player.trim()) {
            errors.push(`${loc}.cards[${ci}]: missing player`);
          }
          if (!Number.isInteger(c.minute) || c.minute < 1 || c.minute > 130) {
            errors.push(`${loc}.cards[${ci}]: invalid minute ${c.minute}`);
          }
          if (c.type !== 'yellow' && c.type !== 'red') {
            errors.push(`${loc}.cards[${ci}]: invalid card type ${c.type}`);
          }
          if (c.team !== 'milan' && c.team !== 'opp') {
            errors.push(`${loc}.cards[${ci}]: invalid team ${c.team}`);
          }
        });
      }
    }

    const dedupe = `${m.date}::${String(m.opponent || '').trim().toLowerCase()}::${m.venue}`;
    if (seenKeys.has(dedupe)) {
      errors.push(`${loc}: duplicate match key (${dedupe})`);
    } else {
      seenKeys.add(dedupe);
    }
  });
}

if (errors.length > 0) {
  console.error(`\n[validate-data] FAILED with ${errors.length} error(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`[validate-data] OK — validated ${totalMatches} AC Milan match records with zero errors.`);
