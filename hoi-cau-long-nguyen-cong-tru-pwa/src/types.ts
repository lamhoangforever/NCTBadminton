export type Gender = 'M' | 'F';

export interface RankConfig {
  id: string;
  name: string;
  score: number;
  order: number;
}

export interface PairingRule {
  rankA: string;
  rankB: string;
}

export type PairingMode = 'same_rank' | 'balanced_score' | 'custom_rules';

export interface ClubSettings {
  clubName: string;
  ranks: RankConfig[];
  allowCrossGender: boolean;
  pairingMode: PairingMode;
  maxScoreDiff: number;
  allowedPairs: PairingRule[];
}

export interface Athlete {
  id: string;
  code: string;
  fullName: string;
  gender: Gender;
  rankId: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type EventCategory =
  | 'mens_singles'
  | 'womens_singles'
  | 'mens_doubles'
  | 'womens_doubles'
  | 'mixed_doubles';

export type TournamentFormat = 'round_robin' | 'knockout' | 'group_knockout';

export interface ScoringRule {
  sets: 1 | 3;
  pointsToWin: number;
  winByTwo: boolean;
  maxPoints: number;
}

export interface EntryPair {
  id: string;
  displayName: string;
  athleteIds: string[];
  seed?: number;
  groupId?: string;
  totalRankScore?: number;
}

export interface PublicEntryPair {
  id: string;
  displayName: string;
  seed?: number;
  groupId?: string;
}

export interface SetScore {
  a: number;
  b: number;
}

export type MatchStatus = 'pending' | 'playing' | 'completed' | 'walkover';

export interface Match {
  id: string;
  eventId: string;
  stage: 'group' | 'knockout';
  round: number;
  roundName: string;
  bracketPosition?: number;
  groupId?: string;
  entryAId: string | null;
  entryBId: string | null;
  isBye?: boolean;
  nextMatchId?: string;
  nextMatchSlot?: 'A' | 'B';
  court?: number;
  scheduledTime?: string;
  status: MatchStatus;
  sets: SetScore[];
  winnerId: string | null;
  walkoverWinner?: 'A' | 'B';
  updatedAt: string;
}

export interface TournamentEvent {
  id: string;
  category: EventCategory;
  format: TournamentFormat;
  groupCount?: number;
  advancePerGroup?: number;
  qualifyingRule: ScoringRule;
  finalRule: ScoringRule;
  entries: EntryPair[];
  matches: Match[];
}

export interface PublicTournamentEvent {
  id: string;
  category: EventCategory;
  format: TournamentFormat;
  groupCount?: number;
  advancePerGroup?: number;
  qualifyingRule: ScoringRule;
  finalRule: ScoringRule;
  entries: PublicEntryPair[];
  matches: Match[];
}

export interface Tournament {
  id: string;
  name: string;
  date: string;
  location: string;
  courtCount: number;
  startTime: string;
  matchDurationMin: number;
  status: 'draft' | 'ongoing' | 'completed';
  events: TournamentEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicTournament {
  id: string;
  name: string;
  date: string;
  location: string;
  courtCount: number;
  startTime: string;
  matchDurationMin: number;
  status: 'draft' | 'ongoing' | 'completed';
  events: PublicTournamentEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface ClubDatabase {
  version: number;
  updatedAt: string;
  settings: ClubSettings;
  athletes: Athlete[];
  tournaments: Tournament[];
}

export interface PublicDatabase {
  version: number;
  updatedAt: string;
  clubName: string;
  tournaments: PublicTournament[];
}

export interface StateApiResponse {
  role: 'admin' | 'viewer';
  etag: string;
  data: ClubDatabase | PublicDatabase;
}

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'conflict' | 'error';

export interface PendingMutation {
  id: string;
  createdAt: string;
  baseVersion: number;
  description: string;
  nextData: ClubDatabase;
}

export interface StandingRow {
  entryId: string;
  displayName: string;
  played: number;
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  setDiff: number;
  pointsWon: number;
  pointsLost: number;
  pointDiff: number;
  rank: number;
  tieBreakNote?: string;
}
