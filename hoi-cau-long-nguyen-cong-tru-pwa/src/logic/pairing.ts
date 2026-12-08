import type {
  Athlete,
  ClubSettings,
  EntryPair,
  EventCategory,
} from '../types';

export function shuffleArray<T>(arr: T[], rng: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function isAthleteEligibleForCategory(
  athlete: Athlete,
  category: EventCategory,
  allowCrossGender: boolean
): boolean {
  if (!athlete.active) return false;
  if (allowCrossGender) return true;

  switch (category) {
    case 'mens_singles':
    case 'mens_doubles':
      return athlete.gender === 'M';
    case 'womens_singles':
    case 'womens_doubles':
      return athlete.gender === 'F';
    case 'mixed_doubles':
      return true;
  }
}

export function getRankScore(rankId: string, settings: ClubSettings): number {
  return settings.ranks.find((r) => r.id === rankId)?.score ?? 0;
}

export function isRankPairAllowed(
  rankA: string,
  rankB: string,
  settings: ClubSettings
): boolean {
  if (settings.pairingMode === 'same_rank') {
    return rankA === rankB;
  }
  if (settings.pairingMode === 'custom_rules') {
    return settings.allowedPairs.some(
      (rule) =>
        (rule.rankA === rankA && rule.rankB === rankB) ||
        (rule.rankA === rankB && rule.rankB === rankA)
    );
  }
  return true;
}

export interface AutoPairingResult {
  entries: EntryPair[];
  unpaired: Athlete[];
}

export function generateAutoPairs(
  athletes: Athlete[],
  category: EventCategory,
  settings: ClubSettings,
  mode: 'auto_balanced' | 'random',
  rng: () => number = Math.random
): AutoPairingResult {
  const eligible = athletes.filter((a) =>
    isAthleteEligibleForCategory(a, category, settings.allowCrossGender)
  );

  // Nội dung đánh đơn
  if (category === 'mens_singles' || category === 'womens_singles') {
    const ordered =
      mode === 'random' ? shuffleArray(eligible, rng) : [...eligible];
    return {
      entries: ordered.map((a) => ({
        id: crypto.randomUUID(),
        displayName: a.fullName,
        athleteIds: [a.id],
        totalRankScore: getRankScore(a.rankId, settings),
      })),
      unpaired: [],
    };
  }

  // Đôi nam nữ: tách Nam và Nữ (nếu không cho đánh chéo giới)
  if (category === 'mixed_doubles' && !settings.allowCrossGender) {
    let males = eligible.filter((a) => a.gender === 'M');
    let females = eligible.filter((a) => a.gender === 'F');

    if (mode === 'random') {
      males = shuffleArray(males, rng);
      females = shuffleArray(females, rng);
    } else {
      // Cân bằng: Nam mạnh ghép Nữ yếu hơn để tổng điểm các cặp gần nhau
      males.sort(
        (a, b) =>
          getRankScore(b.rankId, settings) - getRankScore(a.rankId, settings)
      );
      females.sort(
        (a, b) =>
          getRankScore(a.rankId, settings) - getRankScore(b.rankId, settings)
      );
    }

    const entries: EntryPair[] = [];
    const usedFemales = new Set<string>();
    const unpaired: Athlete[] = [];

    for (const m of males) {
      const mScore = getRankScore(m.rankId, settings);
      let candidateIdx = -1;

      if (mode === 'random') {
        candidateIdx = females.findIndex((f) => !usedFemales.has(f.id));
      } else if (settings.pairingMode === 'custom_rules') {
        candidateIdx = females.findIndex(
          (f) =>
            !usedFemales.has(f.id) &&
            isRankPairAllowed(m.rankId, f.rankId, settings)
        );
      } else if (settings.pairingMode === 'same_rank') {
        candidateIdx = females.findIndex(
          (f) => !usedFemales.has(f.id) && f.rankId === m.rankId
        );
      } else {
        candidateIdx = females.findIndex((f) => !usedFemales.has(f.id));
      }

      if (candidateIdx >= 0) {
        const f = females[candidateIdx];
        usedFemales.add(f.id);
        entries.push({
          id: crypto.randomUUID(),
          displayName: `${m.fullName} - ${f.fullName}`,
          athleteIds: [m.id, f.id],
          totalRankScore: mScore + getRankScore(f.rankId, settings),
        });
      } else {
        unpaired.push(m);
      }
    }

    for (const f of females) {
      if (!usedFemales.has(f.id)) unpaired.push(f);
    }

    return { entries, unpaired };
  }

  // Đôi nam hoặc Đôi nữ (hoặc cho phép chéo giới)
  if (mode === 'random') {
    const shuffled = shuffleArray(eligible, rng);
    const entries: EntryPair[] = [];
    const unpaired: Athlete[] = [];
    for (let i = 0; i < shuffled.length; i += 2) {
      if (i + 1 < shuffled.length) {
        const a = shuffled[i];
        const b = shuffled[i + 1];
        entries.push({
          id: crypto.randomUUID(),
          displayName: `${a.fullName} - ${b.fullName}`,
          athleteIds: [a.id, b.id],
          totalRankScore:
            getRankScore(a.rankId, settings) + getRankScore(b.rankId, settings),
        });
      } else {
        unpaired.push(shuffled[i]);
      }
    }
    return { entries, unpaired };
  }

  // Chế độ tự động cân bằng hoặc theo quy tắc trình
  const sorted = [...eligible].sort(
    (a, b) =>
      getRankScore(b.rankId, settings) - getRankScore(a.rankId, settings)
  );
  const used = new Set<string>();
  const entries: EntryPair[] = [];
  const unpaired: Athlete[] = [];

  if (settings.pairingMode === 'balanced_score') {
    // Ghép đầu-cuối (mạnh nhất với yếu nhất) để tổng điểm cân bằng nhất
    let left = 0;
    let right = sorted.length - 1;
    while (left < right) {
      const a = sorted[left];
      const b = sorted[right];
      entries.push({
        id: crypto.randomUUID(),
        displayName: `${a.fullName} - ${b.fullName}`,
        athleteIds: [a.id, b.id],
        totalRankScore:
          getRankScore(a.rankId, settings) + getRankScore(b.rankId, settings),
      });
      used.add(a.id);
      used.add(b.id);
      left++;
      right--;
    }
    if (left === right) {
      unpaired.push(sorted[left]);
    }
    return { entries, unpaired };
  }

  // same_rank hoặc custom_rules
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    if (used.has(a.id)) continue;
    let matchIdx = -1;
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      if (used.has(b.id)) continue;
      if (isRankPairAllowed(a.rankId, b.rankId, settings)) {
        matchIdx = j;
        break;
      }
    }
    if (matchIdx >= 0) {
      const b = sorted[matchIdx];
      used.add(a.id);
      used.add(b.id);
      entries.push({
        id: crypto.randomUUID(),
        displayName: `${a.fullName} - ${b.fullName}`,
        athleteIds: [a.id, b.id],
        totalRankScore:
          getRankScore(a.rankId, settings) + getRankScore(b.rankId, settings),
      });
    } else {
      unpaired.push(a);
    }
  }

  return { entries, unpaired };
}
