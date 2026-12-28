export type MatchVenue = 'home' | 'away' | 'neutral';

export type MatchResult = 'W' | 'D' | 'L';

export type MatchDataSource = 'openfootball' | 'football-charts' | 'manual';

export interface MatchScorer {
  player: string;
  minute: number;
  team: 'milan' | 'opp';
  isPenalty?: boolean;
  isOwnGoal?: boolean;
}

export interface MatchCard {
  player: string;
  minute: number;
  type: 'yellow' | 'red';
  team: 'milan' | 'opp';
}

export interface MilanMatch {
  id: string;
  slug: string;
  season: string;
  date: string; // YYYY-MM-DD
  competition: string;
  round?: string;
  opponent: string;
  opponentSlug: string;
  venue: MatchVenue;
  milanGoals: number;
  oppGoals: number;
  htMilan?: number;
  htOpp?: number;
  scorers?: MatchScorer[];
  cards?: MatchCard[];
  fanNote?: string;
  source: MatchDataSource;
}
