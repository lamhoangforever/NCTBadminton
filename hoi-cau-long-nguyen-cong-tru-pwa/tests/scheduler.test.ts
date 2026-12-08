import { describe, expect, it } from 'vitest';
import {
  autoScheduleTournament,
  validateScheduleEdit,
} from '../src/logic/scheduler';
import { DEFAULT_FINAL_RULE, DEFAULT_QUALIFYING_RULE } from '../src/constants/defaults';
import type { Tournament } from '../src/types';

function makeSampleTournament(): Tournament {
  return {
    id: 't1',
    name: 'Giải Test',
    date: '2026-12-10',
    location: 'Sân NCT',
    courtCount: 2,
    startTime: '08:00',
    matchDurationMin: 20,
    status: 'ongoing',
    createdAt: '2026-12-08T00:00:00Z',
    updatedAt: '2026-12-08T00:00:00Z',
    events: [
      {
        id: 'ev1',
        category: 'mens_singles',
        format: 'round_robin',
        qualifyingRule: DEFAULT_QUALIFYING_RULE,
        finalRule: DEFAULT_FINAL_RULE,
        entries: [
          { id: 'e1', displayName: 'VĐV 1', athleteIds: ['a1'] },
          { id: 'e2', displayName: 'VĐV 2', athleteIds: ['a2'] },
          { id: 'e3', displayName: 'VĐV 3', athleteIds: ['a3'] },
        ],
        matches: [
          {
            id: 'm1',
            eventId: 'ev1',
            stage: 'group',
            round: 1,
            roundName: 'Lượt 1',
            entryAId: 'e1',
            entryBId: 'e2',
            status: 'pending',
            sets: [],
            winnerId: null,
            updatedAt: '',
          },
          {
            id: 'm2',
            eventId: 'ev1',
            stage: 'group',
            round: 2,
            roundName: 'Lượt 2',
            entryAId: 'e1',
            entryBId: 'e3',
            status: 'pending',
            sets: [],
            winnerId: null,
            updatedAt: '',
          },
        ],
      },
      {
        id: 'ev2',
        category: 'mens_doubles',
        format: 'round_robin',
        qualifyingRule: DEFAULT_QUALIFYING_RULE,
        finalRule: DEFAULT_FINAL_RULE,
        entries: [
          // a1 đánh cả đơn và đôi -> không được xếp trùng giờ với m1 hoặc m2
          { id: 'd1', displayName: 'VĐV 1 - VĐV 4', athleteIds: ['a1', 'a4'] },
          { id: 'd2', displayName: 'VĐV 5 - VĐV 6', athleteIds: ['a5', 'a6'] },
        ],
        matches: [
          {
            id: 'm3',
            eventId: 'ev2',
            stage: 'group',
            round: 1,
            roundName: 'Lượt 1',
            entryAId: 'd1',
            entryBId: 'd2',
            status: 'pending',
            sets: [],
            winnerId: null,
            updatedAt: '',
          },
        ],
      },
    ],
  };
}

describe('Xếp lịch & Ràng buộc chống trùng (scheduler.ts)', () => {
  it('không xếp một VĐV thi đấu 2 trận cùng khung giờ ở khác nội dung', () => {
    const scheduled = autoScheduleTournament(makeSampleTournament());
    const m1 = scheduled.events[0].matches.find((m) => m.id === 'm1')!;
    const m2 = scheduled.events[0].matches.find((m) => m.id === 'm2')!;
    const m3 = scheduled.events[1].matches.find((m) => m.id === 'm3')!;

    // Cả 3 trận đều có VĐV a1 tham gia -> phải ở 3 khung giờ khác nhau
    const times = new Set([m1.scheduledTime, m2.scheduledTime, m3.scheduledTime]);
    expect(times.size).toBe(3);
  });

  it('chặn chỉnh sửa lịch thủ công nếu trùng sân hoặc trùng giờ VĐV', () => {
    const scheduled = autoScheduleTournament(makeSampleTournament());
    const m1 = scheduled.events[0].matches.find((m) => m.id === 'm1')!;

    // Thử dời trận m2 vào đúng giờ & sân của m1 -> phải báo lỗi trùng
    const overlapCourt = validateScheduleEdit(
      scheduled,
      'm2',
      m1.court!,
      m1.scheduledTime!
    );
    expect(overlapCourt.valid).toBe(false);

    // Thử dời trận m2 vào sân khác nhưng trùng giờ với m1 (cùng có VĐV a1) -> phải báo lỗi trùng VĐV
    const otherCourt = m1.court === 1 ? 2 : 1;
    const overlapAthlete = validateScheduleEdit(
      scheduled,
      'm2',
      otherCourt,
      m1.scheduledTime!
    );
    expect(overlapAthlete.valid).toBe(false);

    // Dời sang khung giờ trống hoàn toàn -> hợp lệ
    const validEdit = validateScheduleEdit(scheduled, 'm2', 2, '10:00');
    expect(validEdit.valid).toBe(true);
  });
});
