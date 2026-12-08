import type { EntryPair, Match, Tournament } from '../types';

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMin: number): string {
  const wrapped = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Xây dựng map từ entryId -> danh sách athleteIds để phát hiện trùng VĐV xuyên suốt mọi nội dung của giải.
 */
function buildEntryAthleteMap(tournament: Tournament): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const ev of tournament.events) {
    for (const e of ev.entries) {
      map.set(e.id, e.athleteIds);
    }
  }
  return map;
}

function getMatchAthletes(
  match: Match,
  entryMap: Map<string, string[]>
): string[] {
  const ids: string[] = [];
  if (match.entryAId) {
    ids.push(...(entryMap.get(match.entryAId) || [match.entryAId]));
  }
  if (match.entryBId) {
    ids.push(...(entryMap.get(match.entryBId) || [match.entryBId]));
  }
  return ids;
}

function hasCommonAthlete(a: string[], b: string[]): boolean {
  const setA = new Set(a);
  return b.some((id) => setA.has(id));
}

function timesOverlap(
  timeA: string,
  timeB: string,
  durationMin: number
): boolean {
  const startA = timeToMinutes(timeA);
  const endA = startA + durationMin;
  const startB = timeToMinutes(timeB);
  const endB = startB + durationMin;
  return startA < endB && startB < endA;
}

/**
 * Xếp lịch tự động theo sân và giờ cho toàn bộ giải đấu.
 * Đảm bảo:
 * - Không có 2 trận cùng sân ở cùng khung giờ.
 * - Không để 1 VĐV đánh 2 trận cùng lúc (trùng khung giờ), kể cả ở khác nội dung.
 * - Trận vòng sau (Knockout) được xếp sau trận vòng trước.
 */
export function autoScheduleTournament(tournament: Tournament): Tournament {
  const courtCount = Math.max(1, tournament.courtCount || 1);
  const duration = Math.max(10, tournament.matchDurationMin || 20);
  const baseMin = timeToMinutes(tournament.startTime || '08:00');
  const entryMap = buildEntryAthleteMap(tournament);

  // Gom tất cả trận không phải BYE, sắp xếp theo stage (group trước knockout) rồi theo round
  interface MatchRef {
    eventId: string;
    match: Match;
  }
  const allRefs: MatchRef[] = [];
  for (const ev of tournament.events) {
    for (const m of ev.matches) {
      if (m.isBye) continue;
      allRefs.push({ eventId: ev.id, match: { ...m } });
    }
  }

  allRefs.sort((a, b) => {
    const stageOrder = (s: Match['stage']) => (s === 'group' ? 0 : 1);
    const sDiff = stageOrder(a.match.stage) - stageOrder(b.match.stage);
    if (sDiff !== 0) return sDiff;
    return a.match.round - b.match.round;
  });

  // Lưu lịch đã xếp: slotIndex -> danh sách { court, athleteIds }
  const slotOccupancy = new Map<
    number,
    { usedCourts: Set<number>; athleteIds: Set<string>; matchIds: Set<string> }
  >();
  const matchSlotMap = new Map<string, number>();

  for (const ref of allRefs) {
    const m = ref.match;
    const athletes = getMatchAthletes(m, entryMap);

    // Tìm slot tối thiểu dựa trên các trận tiền nhiệm (nếu là knockout)
    let minSlot = 0;
    if (m.stage === 'knockout') {
      // Đảm bảo sau mọi trận vòng bảng của cùng nội dung
      for (const prev of allRefs) {
        if (prev.eventId !== ref.eventId) continue;
        if (
          prev.match.stage === 'group' ||
          (prev.match.stage === 'knockout' && prev.match.round < m.round)
        ) {
          const prevSlot = matchSlotMap.get(prev.match.id);
          if (typeof prevSlot === 'number') {
            minSlot = Math.max(minSlot, prevSlot + 1);
          }
        }
      }
    }

    let slot = minSlot;
    while (true) {
      let occ = slotOccupancy.get(slot);
      if (!occ) {
        occ = {
          usedCourts: new Set(),
          athleteIds: new Set(),
          matchIds: new Set(),
        };
        slotOccupancy.set(slot, occ);
      }

      // Tìm sân trống trong slot này
      let freeCourt: number | null = null;
      for (let c = 1; c <= courtCount; c++) {
        if (!occ.usedCourts.has(c)) {
          freeCourt = c;
          break;
        }
      }

      const athleteBusy = athletes.some((id) => occ!.athleteIds.has(id));
      if (freeCourt !== null && !athleteBusy) {
        occ.usedCourts.add(freeCourt);
        athletes.forEach((id) => occ!.athleteIds.add(id));
        occ.matchIds.add(m.id);
        matchSlotMap.set(m.id, slot);

        m.court = freeCourt;
        m.scheduledTime = minutesToTime(baseMin + slot * duration);
        break;
      }

      slot++;
    }
  }

  const updatedMap = new Map(allRefs.map((r) => [r.match.id, r.match]));
  return {
    ...tournament,
    events: tournament.events.map((ev) => ({
      ...ev,
      matches: ev.matches.map((m) => updatedMap.get(m.id) || m),
    })),
    updatedAt: new Date().toISOString(),
  };
}

export interface ScheduleValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Kiểm tra ràng buộc khi chỉnh sửa lịch thủ công:
 * 1. Không trùng sân trong cùng khung giờ.
 * 2. Không trùng VĐV trong cùng khung giờ.
 */
export function validateScheduleEdit(
  tournament: Tournament,
  targetMatchId: string,
  newCourt: number,
  newTime: string
): ScheduleValidationResult {
  if (newCourt < 1 || newCourt > tournament.courtCount) {
    return {
      valid: false,
      reason: `Số sân phải từ 1 đến ${tournament.courtCount}`,
    };
  }
  if (!/^\d{2}:\d{2}$/.test(newTime)) {
    return {
      valid: false,
      reason: 'Giờ thi đấu phải theo định dạng HH:MM (VD: 08:30)',
    };
  }

  const duration = Math.max(10, tournament.matchDurationMin || 20);
  const entryMap = buildEntryAthleteMap(tournament);

  let targetMatch: Match | null = null;
  const otherMatches: Match[] = [];

  for (const ev of tournament.events) {
    for (const m of ev.matches) {
      if (m.id === targetMatchId) {
        targetMatch = m;
      } else if (!m.isBye && m.scheduledTime && m.court) {
        otherMatches.push(m);
      }
    }
  }

  if (!targetMatch) {
    return { valid: false, reason: 'Không tìm thấy trận đấu cần sửa' };
  }

  const targetAthletes = getMatchAthletes(targetMatch, entryMap);

  for (const other of otherMatches) {
    if (!other.scheduledTime) continue;
    if (!timesOverlap(newTime, other.scheduledTime, duration)) continue;

    if (other.court === newCourt) {
      return {
        valid: false,
        reason: `Trùng sân ${newCourt} lúc ${other.scheduledTime} (${other.roundName})`,
      };
    }

    const otherAthletes = getMatchAthletes(other, entryMap);
    if (
      targetAthletes.length > 0 &&
      hasCommonAthlete(targetAthletes, otherAthletes)
    ) {
      return {
        valid: false,
        reason: `Có VĐV bị trùng giờ thi đấu với trận lúc ${other.scheduledTime} tại Sân ${other.court}`,
      };
    }
  }

  return { valid: true };
}

/**
 * Helper kiểm tra nhanh danh sách entries có hợp lệ để tạo lịch không
 */
export function countUnscheduledMatches(entries: EntryPair[], matches: Match[]): number {
  if (entries.length < 2) return 0;
  return matches.filter((m) => !m.isBye && (!m.court || !m.scheduledTime)).length;
}
