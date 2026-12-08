import { describe, expect, it } from 'vitest';
import {
  assignGroups,
  generateKnockoutBracket,
  generateRoundRobinMatches,
  propagateWinnerToNextMatch,
} from '../src/logic/bracket';
import type { EntryPair } from '../src/types';

function makeEntries(count: number): EntryPair[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `e${i + 1}`,
    displayName: `Đội ${i + 1}`,
    athleteIds: [`a${i * 2 + 1}`, `a${i * 2 + 2}`],
  }));
}

describe('Chia bảng & Tạo nhánh đấu (bracket.ts)', () => {
  it('rải hạt giống đều vào các bảng khác nhau', () => {
    const entries = makeEntries(8);
    entries[0].seed = 1;
    entries[1].seed = 2;
    const grouped = assignGroups(entries, 2, () => 0.4);
    const seed1 = grouped.find((e) => e.id === 'e1');
    const seed2 = grouped.find((e) => e.id === 'e2');
    expect(seed1?.groupId).toBeDefined();
    expect(seed2?.groupId).toBeDefined();
    expect(seed1?.groupId).not.toBe(seed2?.groupId);
  });

  it('sinh đúng số trận vòng tròn cho số đội chẵn và lẻ (BYE)', () => {
    const entries5 = makeEntries(5);
    const matches5 = generateRoundRobinMatches('ev1', entries5, 'A');
    // 5 đội đấu vòng tròn: 5 * 4 / 2 = 10 trận
    expect(matches5).toHaveLength(10);

    const entries4 = makeEntries(4);
    const matches4 = generateRoundRobinMatches('ev1', entries4, 'B');
    // 4 đội: 4 * 3 / 2 = 6 trận
    expect(matches4).toHaveLength(6);
  });

  it('xử lý BYE ở loại trực tiếp 5 đội và đẩy đội thắng vào vòng sau', () => {
    const entries = makeEntries(5);
    entries[0].seed = 1;
    const matches = generateKnockoutBracket('ev1', entries, () => 0.5);

    const round1 = matches.filter((m) => m.round === 1);
    const round2 = matches.filter((m) => m.round === 2);
    const round3 = matches.filter((m) => m.round === 3);

    expect(round1).toHaveLength(4); // Nhánh 8 đội -> 4 trận vòng 1
    expect(round2).toHaveLength(2); // Bán kết
    expect(round3).toHaveLength(1); // Chung kết

    const byeMatches = round1.filter((m) => m.isBye);
    expect(byeMatches).toHaveLength(3); // 8 - 5 = 3 đội được BYE

    // Kiểm tra đội không BYE ở vòng 1 khi thắng được đẩy lên Bán kết
    const realR1 = round1.find((m) => !m.isBye)!;
    expect(realR1.entryAId).toBeTruthy();
    expect(realR1.entryBId).toBeTruthy();

    const completedR1 = {
      ...realR1,
      status: 'completed' as const,
      winnerId: realR1.entryAId,
    };
    const nextMatches = propagateWinnerToNextMatch(matches, completedR1);
    const targetSemi = nextMatches.find((m) => m.id === realR1.nextMatchId)!;
    if (realR1.nextMatchSlot === 'A') {
      expect(targetSemi.entryAId).toBe(realR1.entryAId);
    } else {
      expect(targetSemi.entryBId).toBe(realR1.entryAId);
    }
  });
});
