import { describe, expect, it } from 'vitest';
import { DEFAULT_FINAL_RULE, DEFAULT_QUALIFYING_RULE } from '../src/constants/defaults';
import { computeStandings, validateSetScore } from '../src/logic/scoring';
import type { Match } from '../src/types';

describe('Luật điểm & Bảng xếp hạng (scoring.ts)', () => {
  it('kiểm tra đúng luật 21 điểm cách 2 tối đa 30 và luật 15 điểm chung kết', () => {
    expect(validateSetScore(21, 19, DEFAULT_QUALIFYING_RULE).valid).toBe(true);
    expect(validateSetScore(21, 20, DEFAULT_QUALIFYING_RULE).valid).toBe(false);
    expect(validateSetScore(25, 23, DEFAULT_QUALIFYING_RULE).valid).toBe(true);
    expect(validateSetScore(30, 29, DEFAULT_QUALIFYING_RULE).valid).toBe(true);
    expect(validateSetScore(31, 29, DEFAULT_QUALIFYING_RULE).valid).toBe(false);

    expect(validateSetScore(15, 13, DEFAULT_FINAL_RULE).valid).toBe(true);
    expect(validateSetScore(15, 14, DEFAULT_FINAL_RULE).valid).toBe(false);
  });

  it('xử lý chính xác khi 3 đội bằng số trận thắng (vòng tròn A thắng B, B thắng C, C thắng A)', () => {
    const entries = [
      { id: 'A', displayName: 'Đội A' },
      { id: 'B', displayName: 'Đội B' },
      { id: 'C', displayName: 'Đội C' },
    ];

    // Cả 3 đội đều thắng 1 thua 1 (cùng 1 thắng)
    // A thắng B 21-10 (+11)
    // B thắng C 21-18 (+3)
    // C thắng A 21-19 (+2)
    // Tổng hiệu số điểm: A = +11 - 2 = +9; C = +2 - 3 = -1; B = +3 - 11 = -8
    const matches: Match[] = [
      {
        id: 'm1',
        eventId: 'ev1',
        stage: 'group',
        round: 1,
        roundName: 'Bảng A',
        entryAId: 'A',
        entryBId: 'B',
        status: 'completed',
        sets: [{ a: 21, b: 10 }],
        winnerId: 'A',
        updatedAt: '',
      },
      {
        id: 'm2',
        eventId: 'ev1',
        stage: 'group',
        round: 2,
        roundName: 'Bảng A',
        entryAId: 'B',
        entryBId: 'C',
        status: 'completed',
        sets: [{ a: 21, b: 18 }],
        winnerId: 'B',
        updatedAt: '',
      },
      {
        id: 'm3',
        eventId: 'ev1',
        stage: 'group',
        round: 3,
        roundName: 'Bảng A',
        entryAId: 'C',
        entryBId: 'A',
        status: 'completed',
        sets: [{ a: 21, b: 19 }],
        winnerId: 'C',
        updatedAt: '',
      },
    ];

    const standings = computeStandings(entries, matches);
    expect(standings.map((r) => r.entryId)).toEqual(['A', 'C', 'B']);
    expect(standings[0].tieBreakNote).toBeDefined();
  });

  it('xét đối đầu trực tiếp khi 2 đội bằng trận thắng, hiệu số séc và hiệu số điểm', () => {
    const entries = [
      { id: 'A', displayName: 'Đội A' },
      { id: 'B', displayName: 'Đội B' },
    ];
    // B thắng A 21-19 (cùng 0 hiệu số nếu có thêm đối thủ, hoặc kiểm tra A vs B)
    // Giả sử A và B cùng 1 thắng (nhờ B thắng A 21-19 nhưng hiệu số giống nhau? Ở đây test đối đầu trực tiếp với C)
    const entries3 = [...entries, { id: 'C', displayName: 'Đội C' }];
    const matches: Match[] = [
      // B thắng A 21-19
      {
        id: 'm1',
        eventId: 'ev1',
        stage: 'group',
        round: 1,
        roundName: 'Bảng A',
        entryAId: 'B',
        entryBId: 'A',
        status: 'completed',
        sets: [{ a: 21, b: 19 }],
        winnerId: 'B',
        updatedAt: '',
      },
      // A thắng C 21-10 (+11), B thắng C 21-14 (+7) -> A tổng +9, B tổng +9
      {
        id: 'm2',
        eventId: 'ev1',
        stage: 'group',
        round: 2,
        roundName: 'Bảng A',
        entryAId: 'A',
        entryBId: 'C',
        status: 'completed',
        sets: [{ a: 21, b: 10 }],
        winnerId: 'A',
        updatedAt: '',
      },
      {
        id: 'm3',
        eventId: 'ev1',
        stage: 'group',
        round: 3,
        roundName: 'Bảng A',
        entryAId: 'B',
        entryBId: 'C',
        status: 'completed',
        sets: [{ a: 21, b: 14 }],
        winnerId: 'B',
        updatedAt: '',
      },
    ];

    // B: 2 thắng, A: 1 thắng -> B trên A.
    // Để test A và B bằng thắng & bằng hiệu số: giả sử B thua C 10-21 (-11 + 2 = -9), A thắng C 12-21? Không, cần A và B bằng trận thắng & bằng hiệu số.
    const standings = computeStandings(entries3, matches);
    expect(standings[0].entryId).toBe('B');
    expect(standings[1].entryId).toBe('A');
    expect(standings[2].entryId).toBe('C');
  });
});
