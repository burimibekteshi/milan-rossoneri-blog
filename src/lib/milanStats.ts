import type { MatchResult, MilanMatch } from '../types/milan';

export interface AggregateStats {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  ppg: number;
  projected38Points: number;
  winPct: number;
  cleanSheets: number;
  cleanSheetPct: number;
  bttsCount: number;
  bttsPct: number;
}

export interface StreakSummary {
  activeUnbeaten: number;
  activeWinning: number;
  activeLosing: number;
  activeScoring: number;
  activeCleanSheets: number;
  longestUnbeaten: number;
  longestWinning: number;
  longestLosing: number;
  longestScoring: number;
  longestCleanSheets: number;
}

export interface HalfSplits {
  matchesWithHt: number;
  firstHalfFor: number;
  firstHalfAgainst: number;
  secondHalfFor: number;
  secondHalfAgainst: number;
}

export interface GoalBucket {
  label: string;
  minStart: number;
  minEnd: number;
  scored: number;
  conceded: number;
}

export interface GoalTimingAnalysis {
  matchesWithMinutes: number;
  buckets: GoalBucket[];
}

export interface PpgPoint {
  matchIndex: number;
  date: string;
  opponent: string;
  result: MatchResult;
  cumulativePoints: number;
  cumulativePpg: number;
}

export interface OpponentH2H {
  opponent: string;
  opponentSlug: string;
  overall: AggregateStats;
  home: AggregateStats;
  away: AggregateStats;
  lastFive: MilanMatch[];
  allMatches: MilanMatch[];
}

export function getMatchResult(match: MilanMatch): MatchResult {
  if (match.milanGoals > match.oppGoals) return 'W';
  if (match.milanGoals < match.oppGoals) return 'L';
  return 'D';
}

export function getMatchPoints(match: MilanMatch): number {
  const res = getMatchResult(match);
  if (res === 'W') return 3;
  if (res === 'D') return 1;
  return 0;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeAggregateStats(matches: MilanMatch[]): AggregateStats {
  const played = matches.length;
  if (played === 0) {
    return {
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      points: 0,
      ppg: 0,
      projected38Points: 0,
      winPct: 0,
      cleanSheets: 0,
      cleanSheetPct: 0,
      bttsCount: 0,
      bttsPct: 0,
    };
  }

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  let cleanSheets = 0;
  let bttsCount = 0;

  for (const m of matches) {
    const res = getMatchResult(m);
    if (res === 'W') wins += 1;
    else if (res === 'D') draws += 1;
    else losses += 1;

    goalsFor += m.milanGoals;
    goalsAgainst += m.oppGoals;
    if (m.oppGoals === 0) cleanSheets += 1;
    if (m.milanGoals > 0 && m.oppGoals > 0) bttsCount += 1;
  }

  const points = wins * 3 + draws;
  const ppg = points / played;

  return {
    played,
    wins,
    draws,
    losses,
    goalsFor,
    goalsAgainst,
    goalDiff: goalsFor - goalsAgainst,
    points,
    ppg: round2(ppg),
    projected38Points: Math.round(ppg * 38),
    winPct: round1((wins / played) * 100),
    cleanSheets,
    cleanSheetPct: round1((cleanSheets / played) * 100),
    bttsCount,
    bttsPct: round1((bttsCount / played) * 100),
  };
}

export function computeHomeAwaySplits(matches: MilanMatch[]): {
  home: AggregateStats;
  away: AggregateStats;
} {
  return {
    home: computeAggregateStats(matches.filter((m) => m.venue === 'home')),
    away: computeAggregateStats(matches.filter((m) => m.venue === 'away')),
  };
}

/**
 * Computes both active (ending on the most recent match) and longest streaks
 * over a set of matches. Input may be in any order; sorted chronologically internally.
 */
export function computeStreaks(matches: MilanMatch[]): StreakSummary {
  const chrono = [...matches].sort((a, b) => a.date.localeCompare(b.date));

  let curUnbeaten = 0;
  let curWinning = 0;
  let curLosing = 0;
  let curScoring = 0;
  let curClean = 0;

  let maxUnbeaten = 0;
  let maxWinning = 0;
  let maxLosing = 0;
  let maxScoring = 0;
  let maxClean = 0;

  for (const m of chrono) {
    const res = getMatchResult(m);
    curUnbeaten = res !== 'L' ? curUnbeaten + 1 : 0;
    curWinning = res === 'W' ? curWinning + 1 : 0;
    curLosing = res === 'L' ? curLosing + 1 : 0;
    curScoring = m.milanGoals > 0 ? curScoring + 1 : 0;
    curClean = m.oppGoals === 0 ? curClean + 1 : 0;

    if (curUnbeaten > maxUnbeaten) maxUnbeaten = curUnbeaten;
    if (curWinning > maxWinning) maxWinning = curWinning;
    if (curLosing > maxLosing) maxLosing = curLosing;
    if (curScoring > maxScoring) maxScoring = curScoring;
    if (curClean > maxClean) maxClean = curClean;
  }

  return {
    activeUnbeaten: curUnbeaten,
    activeWinning: curWinning,
    activeLosing: curLosing,
    activeScoring: curScoring,
    activeCleanSheets: curClean,
    longestUnbeaten: maxUnbeaten,
    longestWinning: maxWinning,
    longestLosing: maxLosing,
    longestScoring: maxScoring,
    longestCleanSheets: maxClean,
  };
}

export function computeHalfSplits(matches: MilanMatch[]): HalfSplits {
  let matchesWithHt = 0;
  let firstHalfFor = 0;
  let firstHalfAgainst = 0;
  let secondHalfFor = 0;
  let secondHalfAgainst = 0;

  for (const m of matches) {
    if (typeof m.htMilan === 'number' && typeof m.htOpp === 'number') {
      matchesWithHt += 1;
      firstHalfFor += m.htMilan;
      firstHalfAgainst += m.htOpp;
      secondHalfFor += Math.max(0, m.milanGoals - m.htMilan);
      secondHalfAgainst += Math.max(0, m.oppGoals - m.htOpp);
    }
  }

  return {
    matchesWithHt,
    firstHalfFor,
    firstHalfAgainst,
    secondHalfFor,
    secondHalfAgainst,
  };
}

export function computeGoalTimingBuckets(matches: MilanMatch[]): GoalTimingAnalysis {
  const buckets: GoalBucket[] = [
    { label: '0–15', minStart: 1, minEnd: 15, scored: 0, conceded: 0 },
    { label: '16–30', minStart: 16, minEnd: 30, scored: 0, conceded: 0 },
    { label: '31–45+', minStart: 31, minEnd: 45, scored: 0, conceded: 0 },
    { label: '46–60', minStart: 46, minEnd: 60, scored: 0, conceded: 0 },
    { label: '61–75', minStart: 61, minEnd: 75, scored: 0, conceded: 0 },
    { label: '76–90+', minStart: 76, minEnd: 130, scored: 0, conceded: 0 },
  ];

  let matchesWithMinutes = 0;

  for (const m of matches) {
    if (!Array.isArray(m.scorers) || m.scorers.length === 0) continue;
    matchesWithMinutes += 1;

    for (const g of m.scorers) {
      const bucket =
        buckets.find((b) => g.minute >= b.minStart && g.minute <= b.minEnd) ||
        buckets[buckets.length - 1];
      if (g.team === 'milan') bucket.scored += 1;
      else bucket.conceded += 1;
    }
  }

  return { matchesWithMinutes, buckets };
}

export function computePpgTrend(seasonMatches: MilanMatch[]): PpgPoint[] {
  const chrono = [...seasonMatches].sort((a, b) => a.date.localeCompare(b.date));
  let cumPts = 0;
  return chrono.map((m, idx) => {
    cumPts += getMatchPoints(m);
    const n = idx + 1;
    return {
      matchIndex: n,
      date: m.date,
      opponent: m.opponent,
      result: getMatchResult(m),
      cumulativePoints: cumPts,
      cumulativePpg: round2(cumPts / n),
    };
  });
}

export function computeAllOpponentsH2H(matches: MilanMatch[]): OpponentH2H[] {
  const grouped = new Map<string, MilanMatch[]>();
  for (const m of matches) {
    const arr = grouped.get(m.opponentSlug) || [];
    arr.push(m);
    grouped.set(m.opponentSlug, arr);
  }

  const results: OpponentH2H[] = [];
  for (const [opponentSlug, oppMatches] of grouped.entries()) {
    const sorted = [...oppMatches].sort((a, b) => b.date.localeCompare(a.date));
    const splits = computeHomeAwaySplits(sorted);
    results.push({
      opponent: sorted[0].opponent,
      opponentSlug,
      overall: computeAggregateStats(sorted),
      home: splits.home,
      away: splits.away,
      lastFive: sorted.slice(0, 5),
      allMatches: sorted,
    });
  }

  return results.sort((a, b) => {
    if (b.overall.played !== a.overall.played) return b.overall.played - a.overall.played;
    return a.opponent.localeCompare(b.opponent);
  });
}
