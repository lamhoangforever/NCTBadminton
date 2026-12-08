import type { EntryPair, Match, TournamentEvent } from '../types';
import { shuffleArray } from './pairing';
import { computeStandings } from './scoring';

const GROUP_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `m_${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Chia bảng có xét hạt giống (seeding) và bốc thăm ngẫu nhiên các đội còn lại.
 * Hạt giống được rải đều theo kiểu ziczac (snake) để tránh gặp nhau sớm.
 */
export function assignGroups(
  entries: EntryPair[],
  groupCount: number,
  rng: () => number = Math.random
): EntryPair[] {
  if (entries.length === 0) return [];
  const count = Math.max(1, Math.min(groupCount, entries.length, GROUP_NAMES.length));

  const seeded = entries
    .filter((e) => typeof e.seed === 'number' && e.seed > 0)
    .sort((a, b) => (a.seed || 999) - (b.seed || 999));
  const unseeded = shuffleArray(
    entries.filter((e) => !e.seed || e.seed <= 0),
    rng
  );

  const ordered = [...seeded, ...unseeded];
  const result: EntryPair[] = [];

  ordered.forEach((entry, idx) => {
    const cycle = Math.floor(idx / count);
    const pos = idx % count;
    const groupIdx = cycle % 2 === 0 ? pos : count - 1 - pos;
    result.push({
      ...entry,
      groupId: GROUP_NAMES[groupIdx],
    });
  });

  return result;
}

/**
 * Sinh các trận đấu Vòng tròn (Round-Robin) dùng phương pháp xoay vòng (Circle method).
 * Hỗ trợ số đội lẻ (tự động chèn BYE, không sinh trận rác).
 */
export function generateRoundRobinMatches(
  eventId: string,
  entries: EntryPair[],
  groupId?: string
): Match[] {
  if (entries.length < 2) return [];
  const now = new Date().toISOString();
  const list: (EntryPair | null)[] = [...entries];
  if (list.length % 2 === 1) {
    list.push(null); // BYE
  }

  const n = list.length;
  const totalRounds = n - 1;
  const matches: Match[] = [];

  for (let r = 0; r < totalRounds; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (a && b) {
        matches.push({
          id: makeId(),
          eventId,
          stage: 'group',
          round: r + 1,
          roundName: groupId ? `Bảng ${groupId} - Lượt ${r + 1}` : `Lượt ${r + 1}`,
          groupId,
          entryAId: a.id,
          entryBId: b.id,
          status: 'pending',
          sets: [],
          winnerId: null,
          updatedAt: now,
        });
      }
    }
    // Xoay các phần tử trừ phần tử đầu tiên
    const last = list.pop()!;
    list.splice(1, 0, last);
  }

  return matches;
}

function getRoundLabel(totalRounds: number, round: number): string {
  const remaining = totalRounds - round;
  if (remaining === 0) return 'Chung kết';
  if (remaining === 1) return 'Bán kết';
  if (remaining === 2) return 'Tứ kết';
  return `Vòng ${round}`;
}

/**
 * Tạo thứ tự vị trí hạt giống chuẩn cho nhánh đấu kích thước size = 2^k
 * Đảm bảo hạt giống 1 và 2 ở 2 nhánh đối diện nhau.
 */
function buildSeedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const nextSize = order.length * 2 + 1;
    const next: number[] = [];
    for (const s of order) {
      next.push(s, nextSize - s);
    }
    order = next;
  }
  return order;
}

/**
 * Sinh nhánh Loại trực tiếp (Knockout).
 * Xử lý số đội lẻ bằng BYE (ưu tiên hạt giống nhận BYE vòng 1 và tự động vào vòng 2).
 */
export function generateKnockoutBracket(
  eventId: string,
  entries: EntryPair[],
  rng: () => number = Math.random
): Match[] {
  if (entries.length < 2) return [];
  const now = new Date().toISOString();

  // Sắp xếp hạt giống trước, còn lại xáo trộn ngẫu nhiên
  const seeded = entries
    .filter((e) => typeof e.seed === 'number' && e.seed > 0)
    .sort((a, b) => (a.seed || 999) - (b.seed || 999));
  const unseeded = shuffleArray(
    entries.filter((e) => !e.seed || e.seed <= 0),
    rng
  );
  const rankedEntries = [...seeded, ...unseeded];

  let bracketSize = 2;
  let totalRounds = 1;
  while (bracketSize < rankedEntries.length) {
    bracketSize *= 2;
    totalRounds += 1;
  }

  const seedSlots = buildSeedOrder(bracketSize);
  const slotEntries: (EntryPair | null)[] = seedSlots.map((seedPos) =>
    seedPos <= rankedEntries.length ? rankedEntries[seedPos - 1] : null
  );

  // Tạo tất cả các trận theo từng vòng từ cuối về đầu để liên kết nextMatchId
  const roundsMatches: Match[][] = [];
  for (let r = 1; r <= totalRounds; r++) {
    const count = bracketSize / Math.pow(2, r);
    const roundArr: Match[] = [];
    for (let i = 0; i < count; i++) {
      roundArr.push({
        id: makeId(),
        eventId,
        stage: 'knockout',
        round: r,
        roundName: getRoundLabel(totalRounds, r),
        bracketPosition: i + 1,
        entryAId: null,
        entryBId: null,
        status: 'pending',
        sets: [],
        winnerId: null,
        updatedAt: now,
      });
    }
    roundsMatches.push(roundArr);
  }

  // Liên kết nextMatchId
  for (let r = 0; r < totalRounds - 1; r++) {
    const curr = roundsMatches[r];
    const next = roundsMatches[r + 1];
    for (let i = 0; i < curr.length; i++) {
      curr[i].nextMatchId = next[Math.floor(i / 2)].id;
      curr[i].nextMatchSlot = i % 2 === 0 ? 'A' : 'B';
    }
  }

  // Điền đội vào vòng 1 và xử lý BYE
  const round1 = roundsMatches[0];
  for (let i = 0; i < round1.length; i++) {
    const entryA = slotEntries[i * 2];
    const entryB = slotEntries[i * 2 + 1];
    round1[i].entryAId = entryA?.id || null;
    round1[i].entryBId = entryB?.id || null;

    if (entryA && !entryB) {
      round1[i].isBye = true;
      round1[i].status = 'completed';
      round1[i].winnerId = entryA.id;
    } else if (!entryA && entryB) {
      round1[i].isBye = true;
      round1[i].status = 'completed';
      round1[i].winnerId = entryB.id;
    } else if (!entryA && !entryB) {
      round1[i].isBye = true;
      round1[i].status = 'completed';
    }
  }

  // Đẩy các đội được BYE vòng 1 lên vòng 2
  const allMatches = roundsMatches.flat();
  for (const m of round1) {
    if (m.isBye && m.winnerId && m.nextMatchId) {
      const nextM = allMatches.find((nm) => nm.id === m.nextMatchId);
      if (nextM) {
        if (m.nextMatchSlot === 'A') nextM.entryAId = m.winnerId;
        else nextM.entryBId = m.winnerId;
      }
    }
  }

  return allMatches;
}

/**
 * Tạo toàn bộ trận đấu cho một nội dung dựa vào thể thức đã chọn.
 */
export function generateEventMatches(
  event: TournamentEvent,
  rng: () => number = Math.random
): { entries: EntryPair[]; matches: Match[] } {
  if (event.entries.length < 2) {
    return { entries: event.entries, matches: [] };
  }

  if (event.format === 'round_robin') {
    const matches = generateRoundRobinMatches(event.id, event.entries);
    return { entries: event.entries, matches };
  }

  if (event.format === 'knockout') {
    const matches = generateKnockoutBracket(event.id, event.entries, rng);
    return { entries: event.entries, matches };
  }

  // group_knockout: Chia bảng -> sinh trận vòng tròn mỗi bảng -> sinh khung knockout trống
  const groupCount = Math.max(
    2,
    Math.min(event.groupCount || 2, Math.floor(event.entries.length / 2))
  );
  const advancePerGroup = Math.max(1, event.advancePerGroup || 2);
  const groupedEntries = assignGroups(event.entries, groupCount, rng);

  const groupIds = Array.from(
    new Set(groupedEntries.map((e) => e.groupId).filter(Boolean))
  ).sort() as string[];

  const groupMatches: Match[] = [];
  for (const gId of groupIds) {
    const gEntries = groupedEntries.filter((e) => e.groupId === gId);
    groupMatches.push(...generateRoundRobinMatches(event.id, gEntries, gId));
  }

  // Tạo khung nhánh Knockout trống chờ kết quả vòng bảng
  const totalAdvancing = groupIds.length * advancePerGroup;
  const placeholderEntries: EntryPair[] = Array.from(
    { length: totalAdvancing },
    (_, i) => ({
      id: `__TBD_${i}`,
      displayName: 'Chờ kết quả bảng',
      athleteIds: [],
    })
  );
  const koMatches = generateKnockoutBracket(
    event.id,
    placeholderEntries,
    () => 0.5
  ).map((m) => ({
    ...m,
    entryAId: m.entryAId?.startsWith('__TBD_') ? null : m.entryAId,
    entryBId: m.entryBId?.startsWith('__TBD_') ? null : m.entryBId,
    winnerId: m.winnerId?.startsWith('__TBD_') ? null : m.winnerId,
  }));

  return {
    entries: groupedEntries,
    matches: [...groupMatches, ...koMatches],
  };
}

/**
 * Tự động đưa đội thắng của một trận đấu vào trận tiếp theo (Knockout).
 */
export function propagateWinnerToNextMatch(
  matches: Match[],
  completedMatch: Match
): Match[] {
  if (!completedMatch.nextMatchId || !completedMatch.winnerId) {
    return matches;
  }

  return matches.map((m) => {
    if (m.id !== completedMatch.nextMatchId) return m;
    return {
      ...m,
      entryAId:
        completedMatch.nextMatchSlot === 'A'
          ? completedMatch.winnerId
          : m.entryAId,
      entryBId:
        completedMatch.nextMatchSlot === 'B'
          ? completedMatch.winnerId
          : m.entryBId,
      updatedAt: new Date().toISOString(),
    };
  });
}

/**
 * Khi tất cả trận vòng bảng đã xong, tự động điền các đội đứng đầu bảng vào vòng Knockout đầu tiên.
 */
export function advanceGroupStageToKnockout(event: TournamentEvent): Match[] {
  if (event.format !== 'group_knockout') return event.matches;

  const groupMatches = event.matches.filter((m) => m.stage === 'group');
  if (groupMatches.length === 0) return event.matches;
  const allGroupsDone = groupMatches.every(
    (m) => m.status === 'completed' || m.status === 'walkover'
  );
  if (!allGroupsDone) return event.matches;

  const groupIds = Array.from(
    new Set(event.entries.map((e) => e.groupId).filter(Boolean))
  ).sort() as string[];
  const advancePerGroup = Math.max(1, event.advancePerGroup || 2);

  // Xếp chéo bảng: Nhất A gặp Nhì B, Nhất B gặp Nhì A...
  const qualified: string[] = [];
  for (let rank = 0; rank < advancePerGroup; rank++) {
    const order = rank % 2 === 0 ? groupIds : [...groupIds].reverse();
    for (const gId of order) {
      const gEntries = event.entries.filter((e) => e.groupId === gId);
      const gMatches = groupMatches.filter((m) => m.groupId === gId);
      const standings = computeStandings(gEntries, gMatches);
      if (standings[rank]) {
        qualified.push(standings[rank].entryId);
      }
    }
  }

  const koRound1 = event.matches
    .filter((m) => m.stage === 'knockout' && m.round === 1)
    .sort((a, b) => (a.bracketPosition || 0) - (b.bracketPosition || 0));

  const updatedMatches = event.matches.map((m) => ({ ...m }));
  let qIdx = 0;

  for (const r1 of koRound1) {
    const target = updatedMatches.find((m) => m.id === r1.id)!;
    if (!target.isBye) {
      target.entryAId = qualified[qIdx++] || target.entryAId;
      target.entryBId = qualified[qIdx++] || target.entryBId;
    } else {
      target.entryAId = qualified[qIdx++] || target.entryAId;
      if (target.entryAId && !target.entryBId) {
        target.winnerId = target.entryAId;
        target.status = 'completed';
        if (target.nextMatchId) {
          const nextM = updatedMatches.find((nm) => nm.id === target.nextMatchId);
          if (nextM) {
            if (target.nextMatchSlot === 'A') nextM.entryAId = target.winnerId;
            else nextM.entryBId = target.winnerId;
          }
        }
      }
    }
  }

  return updatedMatches;
}
