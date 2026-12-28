import type { MilanMatch } from '../types/milan';
import {
  computeAggregateStats,
  computeHomeAwaySplits,
  computeStreaks,
  getMatchResult,
  type AggregateStats,
  type OpponentH2H,
  type StreakSummary,
} from './milanStats';

function deterministicPick<T>(items: T[], seed: string): T {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return items[hash % items.length];
}

function formatReadableDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function venuePhrase(venue: MilanMatch['venue']): string {
  if (venue === 'home') return 'on home turf in Milan';
  if (venue === 'away') return 'away from home';
  return 'at a neutral venue';
}

export interface MatchNarrativeReport {
  headline: string;
  lead: string;
  paragraphs: string[];
  tags: string[];
}

/**
 * Deterministic, zero-AI rule-based match report generator.
 * Synthesizes natural English prose strictly from verified JSON match fields,
 * historical context, and optional fanNote—never inventing quotes, injuries, or rumors.
 */
export function generateMatchNarrative(
  match: MilanMatch,
  allMatchesChrono: MilanMatch[]
): MatchNarrativeReport {
  const res = getMatchResult(match);
  const margin = Math.abs(match.milanGoals - match.oppGoals);
  const dateDisplay = formatReadableDate(match.date);
  const venueText = venuePhrase(match.venue);
  const roundPrefix = match.round ? `${match.competition} (${match.round})` : match.competition;
  const scoreline = `${match.milanGoals}–${match.oppGoals}`;

  const hasHt = typeof match.htMilan === 'number' && typeof match.htOpp === 'number';
  const htDiff = hasHt ? match.htMilan! - match.htOpp! : 0;
  const isComebackWin = hasHt && htDiff < 0 && res === 'W';
  const isComebackDraw = hasHt && htDiff < 0 && res === 'D';
  const isSurrenderedLead = hasHt && htDiff > 0 && res !== 'W';
  const isCleanSheet = match.oppGoals === 0;
  const isGoalless = match.milanGoals === 0 && match.oppGoals === 0;

  const lateMilanGoals = (match.scorers || []).filter(
    (s) => s.team === 'milan' && s.minute >= 80
  );
  const lateOppGoals = (match.scorers || []).filter(
    (s) => s.team === 'opp' && s.minute >= 80
  );

  // Compute streak entering & after this fixture within the same season
  const seasonUpToMatch = allMatchesChrono.filter(
    (m) => m.season === match.season && m.date <= match.date
  );
  const streakAfter = computeStreaks(seasonUpToMatch);

  // 1. Headline selection
  let headline: string;
  if (isComebackWin) {
    headline = deterministicPick(
      [
        `Second-Half Turnaround Lifts AC Milan Past ${match.opponent} (${scoreline})`,
        `AC Milan Rally From Behind to Defeat ${match.opponent} ${scoreline}`,
      ],
      `${match.slug}-hl`
    );
  } else if (res === 'W' && margin >= 3) {
    headline = deterministicPick(
      [
        `Commanding ${scoreline} Victory for AC Milan Against ${match.opponent}`,
        `AC Milan Overwhelm ${match.opponent} ${scoreline} in ${match.competition}`,
      ],
      `${match.slug}-hl`
    );
  } else if (res === 'W' && isCleanSheet) {
    headline = deterministicPick(
      [
        `AC Milan Shut Out ${match.opponent} in ${scoreline} ${match.venue === 'home' ? 'Home' : 'Road'} Win`,
        `Clean Sheet and Three Points: AC Milan Edge ${match.opponent} ${scoreline}`,
      ],
      `${match.slug}-hl`
    );
  } else if (res === 'W') {
    headline = deterministicPick(
      [
        `AC Milan Claim ${scoreline} Win Over ${match.opponent}`,
        `AC Milan Take Maximum Points Against ${match.opponent} (${scoreline})`,
      ],
      `${match.slug}-hl`
    );
  } else if (isGoalless) {
    headline = `Stalemate in ${match.competition}: AC Milan and ${match.opponent} Share a 0–0 Draw`;
  } else if (isComebackDraw) {
    headline = `AC Milan Fight Back After the Break to Draw ${scoreline} With ${match.opponent}`;
  } else if (res === 'D') {
    headline = deterministicPick(
      [
        `Points Shared as AC Milan and ${match.opponent} Finish ${scoreline}`,
        `AC Milan Held to ${scoreline} Draw by ${match.opponent}`,
      ],
      `${match.slug}-hl`
    );
  } else if (margin >= 3) {
    headline = `Heavy ${scoreline} Defeat for AC Milan Against ${match.opponent}`;
  } else {
    headline = deterministicPick(
      [
        `AC Milan Fall ${scoreline} to ${match.opponent} in ${match.competition}`,
        `${match.opponent} Edge AC Milan ${scoreline} ${match.venue === 'home' ? 'in Milan' : 'on the Road'}`,
      ],
      `${match.slug}-hl`
    );
  }

  // 2. Opening lead sentence
  let lead: string;
  if (res === 'W') {
    lead = deterministicPick(
      [
        `On ${dateDisplay}, AC Milan collected all three points ${venueText} with a ${scoreline} win over ${match.opponent} in ${roundPrefix}.`,
        `AC Milan secured a ${scoreline} ${roundPrefix} victory against ${match.opponent} ${venueText} on ${dateDisplay}.`,
        `Playing ${venueText} on ${dateDisplay}, AC Milan defeated ${match.opponent} ${scoreline} in ${roundPrefix}.`,
      ],
      `${match.slug}-lead`
    );
  } else if (res === 'D') {
    lead = deterministicPick(
      [
        `AC Milan and ${match.opponent} split the points in a ${scoreline} ${roundPrefix} draw ${venueText} on ${dateDisplay}.`,
        `On ${dateDisplay}, AC Milan came away with a ${scoreline} draw against ${match.opponent} ${venueText} in ${roundPrefix}.`,
      ],
      `${match.slug}-lead`
    );
  } else {
    lead = deterministicPick(
      [
        `AC Milan suffered a ${scoreline} defeat to ${match.opponent} ${venueText} in ${roundPrefix} on ${dateDisplay}.`,
        `On ${dateDisplay}, AC Milan left empty-handed against ${match.opponent}, falling ${scoreline} ${venueText} in ${roundPrefix}.`,
      ],
      `${match.slug}-lead`
    );
  }

  const paragraphs: string[] = [];

  // 3. Half-time to Full-time flow paragraph (only when HT data is recorded)
  if (hasHt) {
    const htScore = `${match.htMilan}–${match.htOpp}`;
    const milanSecondHalf = match.milanGoals - match.htMilan!;
    const oppSecondHalf = match.oppGoals - match.htOpp!;

    if (isComebackWin) {
      paragraphs.push(
        `Trailing ${htScore} at the interval, AC Milan flipped the contest after halftime by outscoring ${match.opponent} ${milanSecondHalf}–${oppSecondHalf} in the second period to seal the ${scoreline} turnaround.`
      );
    } else if (isComebackDraw) {
      paragraphs.push(
        `After going into the break down ${htScore}, AC Milan responded with a ${milanSecondHalf}–${oppSecondHalf} second-half split to rescue a point at ${scoreline}.`
      );
    } else if (isSurrenderedLead) {
      paragraphs.push(
        `AC Milan carried a ${htScore} advantage into halftime, but ${match.opponent} won the second half ${oppSecondHalf}–${milanSecondHalf} to leave Milan with a ${scoreline} result.`
      );
    } else if (match.htMilan === match.milanGoals && match.htOpp === match.oppGoals) {
      paragraphs.push(
        `All of the scoring came before the break: the ${htScore} halftime scoreline held firm through a goalless second half.`
      );
    } else if (match.htMilan === 0 && match.htOpp === 0 && (match.milanGoals > 0 || match.oppGoals > 0)) {
      paragraphs.push(
        `Following a scoreless opening 45 minutes (0–0 at halftime), the fixture opened up after the restart with ${milanSecondHalf + oppSecondHalf} second-half ${milanSecondHalf + oppSecondHalf === 1 ? 'goal' : 'goals'} deciding the ${scoreline} outcome.`
      );
    } else {
      paragraphs.push(
        `At halftime the scoreboard stood at ${htScore}, before a ${milanSecondHalf}–${oppSecondHalf} second-half tally brought the final margin to ${scoreline}.`
      );
    }
  }

  // 4. Scorer & minute timeline paragraph (strictly when scorers exist)
  if (Array.isArray(match.scorers) && match.scorers.length > 0) {
    const milanList = match.scorers
      .filter((s) => s.team === 'milan')
      .map((s) => `${s.player} (${s.minute}'${s.isPenalty ? ' pen' : ''}${s.isOwnGoal ? ' OG' : ''})`);
    const oppList = match.scorers
      .filter((s) => s.team === 'opp')
      .map((s) => `${s.player} (${s.minute}'${s.isPenalty ? ' pen' : ''}${s.isOwnGoal ? ' OG' : ''})`);

    const parts: string[] = [];
    if (milanList.length > 0) {
      parts.push(`AC Milan's goals were recorded by ${milanList.join(', ')}`);
    }
    if (oppList.length > 0) {
      parts.push(`${match.opponent} replied through ${oppList.join(', ')}`);
    }
    if (lateMilanGoals.length > 0 && res !== 'L') {
      parts.push(`late composure after the 80th minute proved decisive`);
    } else if (lateOppGoals.length > 0 && res !== 'W') {
      parts.push(`late concessions in the closing ten minutes shifted the result`);
    }
    if (parts.length > 0) {
      paragraphs.push(`${parts.join('; ')}.`);
    }
  }

  // 5. Season context & streak paragraph
  const seasonStats = computeAggregateStats(seasonUpToMatch);
  const streakNote =
    streakAfter.activeWinning >= 3
      ? `The victory extended AC Milan's winning run in ${match.season} to ${streakAfter.activeWinning} consecutive matches.`
      : streakAfter.activeUnbeaten >= 4
        ? `The result stretched AC Milan's unbeaten run in ${match.season} to ${streakAfter.activeUnbeaten} straight fixtures.`
        : streakAfter.activeLosing >= 2
          ? `It marked AC Milan's ${streakAfter.activeLosing === 2 ? 'second' : `${streakAfter.activeLosing}th`} consecutive defeat in the ${match.season} campaign.`
          : isCleanSheet && res === 'W'
            ? `Keeping ${match.opponent} off the scoresheet gave AC Milan clean sheet #${seasonStats.cleanSheets} of the ${match.season} season (${seasonStats.cleanSheetPct}% clean-sheet rate).`
            : `After ${seasonStats.played} recorded ${match.season} fixtures, AC Milan stood at ${seasonStats.wins}W–${seasonStats.draws}D–${seasonStats.losses}L (${seasonStats.points} points, ${seasonStats.ppg.toFixed(2)} PPG).`;

  paragraphs.push(streakNote);

  const tags: string[] = [match.season, match.competition, match.venue === 'home' ? 'Home' : match.venue === 'away' ? 'Away' : 'Neutral'];
  if (isCleanSheet) tags.push('Clean Sheet');
  if (isComebackWin) tags.push('Comeback Win');
  if (margin >= 3 && res === 'W') tags.push('3+ Goal Margin');
  if (lateMilanGoals.length > 0) tags.push('Late Goal');

  return { headline, lead, paragraphs, tags };
}

/**
 * Deterministic season status blurb for /stats/.
 */
export function generateSeasonBlurb(
  season: string,
  stats: AggregateStats,
  streaks: StreakSummary,
  matches: MilanMatch[]
): string {
  if (stats.played === 0) {
    return `No completed AC Milan matches are logged yet for ${season}.`;
  }
  const splits = computeHomeAwaySplits(matches);
  const paceClause =
    stats.played < 38
      ? `a ${stats.ppg.toFixed(2)} points-per-game pace (projecting to ${stats.projected38Points} points over a 38-match Serie A campaign)`
      : `an average of ${stats.ppg.toFixed(2)} points per match across ${stats.played} fixtures`;

  const venueClause =
    splits.home.played > 0 && splits.away.played > 0
      ? splits.home.ppg >= splits.away.ppg
        ? `Milan earned ${splits.home.ppg.toFixed(2)} PPG at home compared with ${splits.away.ppg.toFixed(2)} PPG on the road.`
        : `Notably, AC Milan outperformed away from home (${splits.away.ppg.toFixed(2)} PPG) relative to home matches (${splits.home.ppg.toFixed(2)} PPG).`
      : '';

  const streakClause =
    streaks.longestUnbeaten >= 3
      ? `The campaign's best unbeaten stretch reached ${streaks.longestUnbeaten} matches, alongside a ${stats.cleanSheetPct}% clean-sheet rate.`
      : `Milan kept ${stats.cleanSheets} clean sheets (${stats.cleanSheetPct}%).`;

  return `Across ${stats.played} recorded ${season} matches, AC Milan posted a ${stats.wins}W–${stats.draws}D–${stats.losses}L record (${stats.goalsFor} scored, ${stats.goalsAgainst} conceded, ${stats.goalDiff >= 0 ? '+' : ''}${stats.goalDiff} GD) for ${stats.points} points — ${paceClause}. ${venueClause} ${streakClause}`.trim();
}

/**
 * Deterministic opponent head-to-head takeaway for /opponents/[slug]/.
 */
export function generateOpponentNarrative(h2h: OpponentH2H): string {
  const { opponent, overall, home, away } = h2h;
  const dominance =
    overall.wins > overall.losses
      ? `AC Milan hold the upper hand against ${opponent}`
      : overall.wins < overall.losses
        ? `${opponent} have edged recent meetings against AC Milan`
        : `AC Milan and ${opponent} are dead level in recent meetings`;

  const splitSentence =
    home.played > 0 && away.played > 0
      ? `At home, Milan are ${home.wins}W–${home.draws}D–${home.losses}L (${home.goalsFor}–${home.goalsAgainst}); away from home, they are ${away.wins}W–${away.draws}D–${away.losses}L (${away.goalsFor}–${away.goalsAgainst}).`
      : '';

  return `${dominance} across ${overall.played} recorded fixtures (${overall.wins}W–${overall.draws}D–${overall.losses}L, ${overall.ppg.toFixed(2)} PPG, ${overall.goalsFor} goals scored and ${overall.goalsAgainst} conceded). ${splitSentence} Clean sheets have come in ${overall.cleanSheetPct}% of meetings, while both teams scored in ${overall.bttsPct}%.`;
}
