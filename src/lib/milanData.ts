import historicalRaw from '../data/milan-historical.json';
import currentRaw from '../data/milan-2026-27.json';
import type { MilanMatch } from '../types/milan';

let cachedMatches: MilanMatch[] | null = null;

/**
 * Returns all validated AC Milan matches merged from milan-historical.json
 * and milan-2026-27.json, deduplicated and sorted newest-first.
 */
export function getAllMilanMatches(): MilanMatch[] {
  if (cachedMatches) return cachedMatches;

  const combined: MilanMatch[] = [
    ...(Array.isArray(historicalRaw) ? (historicalRaw as MilanMatch[]) : []),
    ...(Array.isArray(currentRaw) ? (currentRaw as MilanMatch[]) : []),
  ];

  const byKey = new Map<string, MilanMatch>();
  for (const m of combined) {
    const key = `${m.date}::${m.opponent.toLowerCase()}::${m.venue}`;
    // Manual 2026-27 or Football Charts records take precedence over basic OpenFootball rows
    const prev = byKey.get(key);
    if (!prev || m.source === 'manual' || (m.source === 'football-charts' && prev.source === 'openfootball')) {
      byKey.set(key, m);
    }
  }

  cachedMatches = Array.from(byKey.values()).sort((a, b) => b.date.localeCompare(a.date));
  return cachedMatches;
}

export function getMilanMatchesChronological(): MilanMatch[] {
  return [...getAllMilanMatches()].reverse();
}

export function hasFootballChartsCredit(): boolean {
  return getAllMilanMatches().some((m) => m.source === 'football-charts');
}

export function getAvailableSeasons(): string[] {
  return Array.from(new Set(getAllMilanMatches().map((m) => m.season))).sort((a, b) =>
    b.localeCompare(a)
  );
}

export function getAvailableCompetitions(): string[] {
  return Array.from(new Set(getAllMilanMatches().map((m) => m.competition))).sort();
}

export function getMatchBySlug(slug: string): MilanMatch | undefined {
  return getAllMilanMatches().find((m) => m.slug === slug);
}
