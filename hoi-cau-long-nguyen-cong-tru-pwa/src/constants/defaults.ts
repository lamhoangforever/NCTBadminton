import { ClubDatabase, ClubSettings, EventCategory, RankConfig, ScoringRule } from '../types';

export const DEFAULT_RANKS: RankConfig[] = [
  { id: 'A', name: 'Trình A', score: 8, order: 1 },
  { id: 'B', name: 'Trình B', score: 7, order: 2 },
  { id: 'C', name: 'Trình C', score: 6, order: 3 },
  { id: 'D', name: 'Trình D', score: 5, order: 4 },
  { id: 'E', name: 'Trình E', score: 4, order: 5 },
  { id: 'F', name: 'Trình F', score: 3, order: 6 },
  { id: 'G', name: 'Trình G', score: 2, order: 7 },
  { id: 'H', name: 'Trình H', score: 1, order: 8 },
];

export const DEFAULT_SETTINGS: ClubSettings = {
  clubName: 'Hội cầu lông Nguyễn Công Trứ',
  ranks: DEFAULT_RANKS,
  allowCrossGender: false,
  pairingMode: 'balanced_score',
  maxScoreDiff: 2,
  allowedPairs: [],
};

export const DEFAULT_QUALIFYING_RULE: ScoringRule = {
  sets: 1,
  pointsToWin: 21,
  winByTwo: true,
  maxPoints: 30,
};

export const DEFAULT_FINAL_RULE: ScoringRule = {
  sets: 3,
  pointsToWin: 15,
  winByTwo: true,
  maxPoints: 30,
};

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  mens_singles: 'Đơn nam',
  womens_singles: 'Đơn nữ',
  mens_doubles: 'Đôi nam',
  womens_doubles: 'Đôi nữ',
  mixed_doubles: 'Đôi nam nữ',
};

export const FORMAT_LABELS = {
  round_robin: 'Vòng tròn',
  knockout: 'Loại trực tiếp',
  group_knockout: 'Vòng bảng + Loại trực tiếp',
} as const;

export function createInitialDatabase(): ClubDatabase {
  const now = new Date().toISOString();
  return {
    version: 1,
    updatedAt: now,
    settings: {
      ...DEFAULT_SETTINGS,
      ranks: DEFAULT_RANKS.map((r) => ({ ...r })),
      allowedPairs: [],
    },
    athletes: [],
    tournaments: [],
  };
}
