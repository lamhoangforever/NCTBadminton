import type {
  EntryPair,
  Match,
  ScoringRule,
  SetScore,
  StandingRow,
} from '../types';

export function validateSetScore(
  scoreA: number,
  scoreB: number,
  rule: ScoringRule
): { valid: boolean; reason?: string } {
  if (!Number.isInteger(scoreA) || !Number.isInteger(scoreB)) {
    return { valid: false, reason: 'Điểm phải là số nguyên' };
  }
  if (scoreA < 0 || scoreB < 0) {
    return { valid: false, reason: 'Điểm không được âm' };
  }
  if (scoreA === scoreB) {
    return { valid: false, reason: 'Séc đấu cầu lông không thể hòa' };
  }

  const hi = Math.max(scoreA, scoreB);
  const lo = Math.min(scoreA, scoreB);

  if (hi > rule.maxPoints) {
    return {
      valid: false,
      reason: `Điểm tối đa của séc là ${rule.maxPoints}`,
    };
  }

  if (hi < rule.pointsToWin) {
    return {
      valid: false,
      reason: `Đội thắng phải đạt ít nhất ${rule.pointsToWin} điểm`,
    };
  }

  if (!rule.winByTwo) {
    if (hi !== rule.pointsToWin) {
      return {
        valid: false,
        reason: `Séc kết thúc ngay khi đạt ${rule.pointsToWin} điểm`,
      };
    }
    return { valid: true };
  }

  // Luật cách 2 điểm, tối đa rule.maxPoints
  if (hi === rule.pointsToWin) {
    if (hi - lo < 2) {
      return {
        valid: false,
        reason: `Ở ${rule.pointsToWin} điểm, phải cách đối thủ ít nhất 2 điểm`,
      };
    }
    return { valid: true };
  }

  if (hi > rule.pointsToWin && hi < rule.maxPoints) {
    if (hi - lo !== 2) {
      return {
        valid: false,
        reason: `Vượt ${rule.pointsToWin} điểm phải thắng đúng cách biệt 2 điểm (VD: ${lo + 2}-${lo})`,
      };
    }
    return { valid: true };
  }

  // hi === rule.maxPoints
  if (lo < rule.maxPoints - 2) {
    return {
      valid: false,
      reason: `Chỉ chạm mốc ${rule.maxPoints} khi hai đội hòa ${rule.maxPoints - 1}-${rule.maxPoints - 1} (hoặc ${rule.maxPoints - 2}-${rule.maxPoints - 2})`,
    };
  }

  return { valid: true };
}

export function evaluateMatchSets(
  sets: SetScore[],
  rule: ScoringRule
): {
  valid: boolean;
  reason?: string;
  setsWonA: number;
  setsWonB: number;
  winnerSide: 'A' | 'B' | null;
} {
  const requiredSetsToWin = rule.sets === 1 ? 1 : 2;
  if (sets.length === 0) {
    return {
      valid: false,
      reason: 'Chưa có điểm séc nào',
      setsWonA: 0,
      setsWonB: 0,
      winnerSide: null,
    };
  }
  if (sets.length > rule.sets) {
    return {
      valid: false,
      reason: `Trận đấu tối đa ${rule.sets} séc`,
      setsWonA: 0,
      setsWonB: 0,
      winnerSide: null,
    };
  }

  let setsWonA = 0;
  let setsWonB = 0;

  for (let i = 0; i < sets.length; i++) {
    if (setsWonA === requiredSetsToWin || setsWonB === requiredSetsToWin) {
      return {
        valid: false,
        reason: `Trận đấu đã kết thúc ở séc ${i}, không thể nhập thêm séc`,
        setsWonA,
        setsWonB,
        winnerSide: null,
      };
    }
    const check = validateSetScore(sets[i].a, sets[i].b, rule);
    if (!check.valid) {
      return {
        valid: false,
        reason: `Séc ${i + 1}: ${check.reason}`,
        setsWonA,
        setsWonB,
        winnerSide: null,
      };
    }
    if (sets[i].a > sets[i].b) setsWonA++;
    else setsWonB++;
  }

  if (setsWonA < requiredSetsToWin && setsWonB < requiredSetsToWin) {
    return {
      valid: false,
      reason: `Chưa có đội nào thắng đủ ${requiredSetsToWin} séc`,
      setsWonA,
      setsWonB,
      winnerSide: null,
    };
  }

  return {
    valid: true,
    setsWonA,
    setsWonB,
    winnerSide: setsWonA === requiredSetsToWin ? 'A' : 'B',
  };
}

interface MiniStats {
  wins: number;
  setDiff: number;
  pointDiff: number;
}

function computeMiniStats(
  entryIds: string[],
  matches: Match[]
): Map<string, MiniStats> {
  const idSet = new Set(entryIds);
  const map = new Map<string, MiniStats>();
  for (const id of entryIds) {
    map.set(id, { wins: 0, setDiff: 0, pointDiff: 0 });
  }

  for (const m of matches) {
    if (m.status !== 'completed' && m.status !== 'walkover') continue;
    if (!m.entryAId || !m.entryBId) continue;
    if (!idSet.has(m.entryAId) || !idSet.has(m.entryBId)) continue;

    const stA = map.get(m.entryAId)!;
    const stB = map.get(m.entryBId)!;

    if (m.winnerId === m.entryAId) stA.wins++;
    else if (m.winnerId === m.entryBId) stB.wins++;

    for (const s of m.sets) {
      if (s.a > s.b) {
        stA.setDiff += 1;
        stB.setDiff -= 1;
      } else if (s.b > s.a) {
        stB.setDiff += 1;
        stA.setDiff -= 1;
      }
      stA.pointDiff += s.a - s.b;
      stB.pointDiff += s.b - s.a;
    }
  }

  return map;
}

/**
 * Tính bảng xếp hạng vòng bảng / vòng tròn theo thứ tự:
 * 1. Số trận thắng
 * 2. Hiệu số séc (toàn bảng)
 * 3. Hiệu số điểm (toàn bảng)
 * 4. Đối đầu trực tiếp:
 *    - Nếu 2 đội bằng nhau ở cả (1), (2), (3) -> xét trận đối đầu trực tiếp.
 *    - Nếu 3+ đội bằng số trận thắng -> xét mini-league đối đầu giữa các đội đồng hạng
 *      (thắng đối đầu -> hiệu số séc đối đầu -> hiệu số điểm đối đầu).
 */
export function computeStandings(
  entries: Pick<EntryPair, 'id' | 'displayName'>[],
  matches: Match[]
): StandingRow[] {
  const rowsMap = new Map<string, StandingRow>();
  for (const e of entries) {
    rowsMap.set(e.id, {
      entryId: e.id,
      displayName: e.displayName,
      played: 0,
      wins: 0,
      losses: 0,
      setsWon: 0,
      setsLost: 0,
      setDiff: 0,
      pointsWon: 0,
      pointsLost: 0,
      pointDiff: 0,
      rank: 0,
    });
  }

  for (const m of matches) {
    if (m.status !== 'completed' && m.status !== 'walkover') continue;
    if (!m.entryAId || !m.entryBId) continue;
    const rowA = rowsMap.get(m.entryAId);
    const rowB = rowsMap.get(m.entryBId);
    if (!rowA || !rowB) continue;

    rowA.played++;
    rowB.played++;

    if (m.winnerId === m.entryAId) {
      rowA.wins++;
      rowB.losses++;
    } else if (m.winnerId === m.entryBId) {
      rowB.wins++;
      rowA.losses++;
    }

    for (const s of m.sets) {
      rowA.pointsWon += s.a;
      rowA.pointsLost += s.b;
      rowB.pointsWon += s.b;
      rowB.pointsLost += s.a;

      if (s.a > s.b) {
        rowA.setsWon++;
        rowB.setsLost++;
      } else if (s.b > s.a) {
        rowB.setsWon++;
        rowA.setsLost++;
      }
    }
  }

  const rows = Array.from(rowsMap.values()).map((r) => ({
    ...r,
    setDiff: r.setsWon - r.setsLost,
    pointDiff: r.pointsWon - r.pointsLost,
  }));

  // Nhóm các đội theo số trận thắng để xử lý đối đầu
  const byWins = new Map<number, StandingRow[]>();
  for (const r of rows) {
    const grp = byWins.get(r.wins) || [];
    grp.push(r);
    byWins.set(r.wins, grp);
  }

  const sorted: StandingRow[] = [];
  const winBuckets = Array.from(byWins.keys()).sort((a, b) => b - a);

  for (const w of winBuckets) {
    const group = byWins.get(w)!;
    if (group.length === 1) {
      sorted.push(group[0]);
      continue;
    }

    if (group.length === 2) {
      const [a, b] = group;
      const cmp = compareTwoWithHeadToHead(a, b, matches);
      if (cmp <= 0) sorted.push(a, b);
      else sorted.push(b, a);
      continue;
    }

    // 3+ đội bằng số trận thắng: áp dụng Mini-league đối đầu trước, sau đó hiệu số toàn bảng
    const tiedIds = group.map((g) => g.entryId);
    const mini = computeMiniStats(tiedIds, matches);
    group.sort((a, b) => {
      if (b.setDiff !== a.setDiff) return b.setDiff - a.setDiff;
      if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;

      const mA = mini.get(a.entryId)!;
      const mB = mini.get(b.entryId)!;
      if (mB.wins !== mA.wins) return mB.wins - mA.wins;
      if (mB.setDiff !== mA.setDiff) return mB.setDiff - mA.setDiff;
      if (mB.pointDiff !== mA.pointDiff) return mB.pointDiff - mA.pointDiff;

      return compareTwoWithHeadToHead(a, b, matches);
    });

    for (const g of group) {
      g.tieBreakNote = `Đồng ${w} thắng (${group.length} đội): xét HS séc -> HS điểm -> đối đầu nhóm`;
    }
    sorted.push(...group);
  }

  return sorted.map((r, idx) => ({ ...r, rank: idx + 1 }));
}

function compareTwoWithHeadToHead(
  a: StandingRow,
  b: StandingRow,
  matches: Match[]
): number {
  if (b.setDiff !== a.setDiff) return b.setDiff - a.setDiff;
  if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;

  // Đối đầu trực tiếp giữa A và B
  const h2h = matches.find(
    (m) =>
      (m.status === 'completed' || m.status === 'walkover') &&
      ((m.entryAId === a.entryId && m.entryBId === b.entryId) ||
        (m.entryAId === b.entryId && m.entryBId === a.entryId))
  );
  if (h2h) {
    if (h2h.winnerId === a.entryId) {
      a.tieBreakNote = 'Hơn đối đầu trực tiếp';
      return -1;
    }
    if (h2h.winnerId === b.entryId) {
      b.tieBreakNote = 'Hơn đối đầu trực tiếp';
      return 1;
    }
  }
  return a.displayName.localeCompare(b.displayName, 'vi');
}
