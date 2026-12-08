import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Download,
  Edit3,
  FileText,
  Volume2,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS } from '../constants/defaults';
import { useApp } from '../context/AppContext';
import {
  advanceGroupStageToKnockout,
  propagateWinnerToNextMatch,
} from '../logic/bracket';
import { validateScheduleEdit } from '../logic/scheduler';
import { announceMatchCall } from '../services/announcer';
import {
  exportTournamentToExcel,
  exportTournamentToPdfPrint,
} from '../services/tournamentExport';
import type { Match, PublicTournament, SetScore } from '../types';
import { ScoreModal } from './ScoreModal';

interface ScheduleTabProps {
  tournament: PublicTournament | null;
}

export const ScheduleTab: React.FC<ScheduleTabProps> = ({ tournament }) => {
  const { role, publicDb, commitAdminChange, showToast } = useApp();
  const [filterCourt, setFilterCourt] = useState<string>('ALL');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');

  const [scoringTarget, setScoringTarget] = useState<{
    eventId: string;
    match: Match;
    teamA: string;
    teamB: string;
    isFinal: boolean;
  } | null>(null);

  const [editingSchedule, setEditingSchedule] = useState<{
    eventId: string;
    match: Match;
    court: number;
    time: string;
  } | null>(null);
  const [scheduleError, setScheduleError] = useState('');

  const matchesList = useMemo(() => {
    if (!tournament) return [];
    const items: {
      eventId: string;
      categoryName: string;
      match: Match;
      teamA: string;
      teamB: string;
      isFinal: boolean;
    }[] = [];

    for (const ev of tournament.events) {
      if (filterCategory !== 'ALL' && ev.id !== filterCategory) continue;
      const entryMap = new Map(ev.entries.map((e) => [e.id, e.displayName]));
      for (const m of ev.matches) {
        if (m.isBye) continue;
        if (filterCourt !== 'ALL' && String(m.court || '') !== filterCourt) {
          continue;
        }
        items.push({
          eventId: ev.id,
          categoryName: CATEGORY_LABELS[ev.category],
          match: m,
          teamA: m.entryAId
            ? entryMap.get(m.entryAId) || 'Chờ xác định'
            : 'Chờ xác định',
          teamB: m.entryBId
            ? entryMap.get(m.entryBId) || 'Chờ xác định'
            : 'Chờ xác định',
          isFinal: m.roundName === 'Chung kết',
        });
      }
    }

    items.sort((a, b) => {
      const tA = a.match.scheduledTime || '99:99';
      const tB = b.match.scheduledTime || '99:99';
      if (tA !== tB) return tA.localeCompare(tB);
      return (a.match.court || 99) - (b.match.court || 99);
    });
    return items;
  }, [filterCategory, filterCourt, tournament]);

  if (!tournament) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm ring-1 ring-slate-200">
        Chưa có giải đấu nào. Ban tổ chức hãy tạo giải mới ở mục Giải đấu.
      </div>
    );
  }

  const handleSaveScore = async (
    sets: SetScore[],
    winnerId: string | null,
    status: 'completed' | 'walkover',
    walkoverWinner?: 'A' | 'B'
  ) => {
    if (!scoringTarget) return;
    await commitAdminChange((prev) => {
      return {
        ...prev,
        tournaments: prev.tournaments.map((t) => {
          if (t.id !== tournament.id) return t;
          return {
            ...t,
            events: t.events.map((ev) => {
              if (ev.id !== scoringTarget.eventId) return ev;
              let updatedMatches = ev.matches.map((m) =>
                m.id === scoringTarget.match.id
                  ? {
                      ...m,
                      sets,
                      winnerId,
                      status,
                      walkoverWinner,
                      updatedAt: new Date().toISOString(),
                    }
                  : m
              );
              const doneMatch = updatedMatches.find(
                (m) => m.id === scoringTarget.match.id
              );
              if (doneMatch) {
                updatedMatches = propagateWinnerToNextMatch(
                  updatedMatches,
                  doneMatch
                );
              }
              const nextEv = { ...ev, matches: updatedMatches };
              nextEv.matches = advanceGroupStageToKnockout(nextEv);
              return nextEv;
            }),
            updatedAt: new Date().toISOString(),
          };
        }),
      };
    }, `Cập nhật tỉ số ${scoringTarget.teamA} vs ${scoringTarget.teamB}`);
    showToast('Đã lưu kết quả trận đấu', 'success');
  };

  const handleSaveScheduleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSchedule) return;

    await commitAdminChange((prev) => {
      const targetT = prev.tournaments.find((t) => t.id === tournament.id);
      if (!targetT) return prev;

      const validation = validateScheduleEdit(
        targetT,
        editingSchedule.match.id,
        editingSchedule.court,
        editingSchedule.time
      );
      if (!validation.valid) {
        setScheduleError(validation.reason || 'Lịch bị trùng');
        throw new Error('VALIDATION_FAILED');
      }

      return {
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id !== tournament.id
            ? t
            : {
                ...t,
                events: t.events.map((ev) =>
                  ev.id !== editingSchedule.eventId
                    ? ev
                    : {
                        ...ev,
                        matches: ev.matches.map((m) =>
                          m.id === editingSchedule.match.id
                            ? {
                                ...m,
                                court: editingSchedule.court,
                                scheduledTime: editingSchedule.time,
                                updatedAt: new Date().toISOString(),
                              }
                            : m
                        ),
                      }
                ),
                updatedAt: new Date().toISOString(),
              }
        ),
      };
    }, 'Chỉnh sửa lịch thi đấu').catch(() => undefined);

    // Nếu không có lỗi validation thì đóng modal
    if (!scheduleError) {
      setEditingSchedule(null);
      showToast('Đã cập nhật sân & giờ thi đấu', 'success');
    }
  };

  const handleSaveScheduleCheckFirst = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSchedule) return;
    // Kiểm tra trên dữ liệu hiện tại trước
    const currentT = tournament as unknown as import('../types').Tournament;
    const check = validateScheduleEdit(
      currentT,
      editingSchedule.match.id,
      editingSchedule.court,
      editingSchedule.time
    );
    if (!check.valid) {
      setScheduleError(check.reason || 'Lịch bị trùng');
      return;
    }
    setScheduleError('');
    await handleSaveScheduleEdit(e);
  };

  return (
    <div className="space-y-3 pb-24">
      <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Lịch thi đấu ({matchesList.length} trận)
            </h2>
            <p className="text-xs text-slate-500">{tournament.name}</p>
          </div>
          <div className="flex gap-1.5">
            <button
              onClick={() => exportTournamentToExcel(tournament)}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 active:bg-emerald-100"
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </button>
            <button
              onClick={() =>
                exportTournamentToPdfPrint(tournament, publicDb.clubName)
              }
              className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-200"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <select
            value={filterCourt}
            onChange={(e) => setFilterCourt(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">Tất cả sân</option>
            {Array.from({ length: tournament.courtCount }, (_, i) => i + 1).map(
              (c) => (
                <option key={c} value={String(c)}>
                  Sân {c}
                </option>
              )
            )}
          </select>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">Tất cả nội dung</option>
            {tournament.events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {CATEGORY_LABELS[ev.category]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {matchesList.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm ring-1 ring-slate-200">
          Chưa có trận đấu nào được tạo.
        </div>
      ) : (
        <div className="space-y-2.5">
          {matchesList.map(
            ({ eventId, categoryName, match, teamA, teamB, isFinal }) => {
              const isDone =
                match.status === 'completed' || match.status === 'walkover';
              const canScore =
                role === 'admin' && match.entryAId && match.entryBId;

              return (
                <div
                  key={match.id}
                  className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-200/80"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                    <span className="truncate">
                      {categoryName} • {match.roundName}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">
                      <CalendarClock className="h-3 w-3 text-emerald-600" />
                      {match.court ? `Sân ${match.court}` : 'Chưa xếp sân'} •{' '}
                      {match.scheduledTime || '--:--'}
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-sm ${
                          match.winnerId && match.winnerId === match.entryAId
                            ? 'font-extrabold text-emerald-700'
                            : 'font-semibold text-slate-800'
                        }`}
                      >
                        {teamA}
                      </span>
                      <div className="flex shrink-0 gap-1">
                        {match.sets.map((s, idx) => (
                          <span
                            key={idx}
                            className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-md px-1.5 text-xs font-bold ${
                              s.a > s.b
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {s.a}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-sm ${
                          match.winnerId && match.winnerId === match.entryBId
                            ? 'font-extrabold text-emerald-700'
                            : 'font-semibold text-slate-800'
                        }`}
                      >
                        {teamB}
                      </span>
                      <div className="flex shrink-0 gap-1">
                        {match.sets.map((s, idx) => (
                          <span
                            key={idx}
                            className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-md px-1.5 text-xs font-bold ${
                              s.b > s.a
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {s.b}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {match.status === 'walkover' && (
                    <p className="mt-1.5 text-[11px] font-semibold text-amber-700">
                      Xử thắng do đối thủ bỏ cuộc
                    </p>
                  )}

                  {role === 'admin' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                      {canScore && (
                        <button
                          onClick={() =>
                            setScoringTarget({
                              eventId,
                              match,
                              teamA,
                              teamB,
                              isFinal,
                            })
                          }
                          className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white active:bg-emerald-700"
                        >
                          {isDone ? 'Sửa tỉ số' : 'Nhập điểm'}
                        </button>
                      )}
                      {match.entryAId && match.entryBId && !isDone && (
                        <button
                          onClick={() =>
                            void announceMatchCall(
                              teamA,
                              teamB,
                              match.court,
                              match.scheduledTime
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 active:bg-sky-100"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          Gọi trận
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setScheduleError('');
                          setEditingSchedule({
                            eventId,
                            match,
                            court: match.court || 1,
                            time: match.scheduledTime || tournament.startTime,
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 active:bg-slate-200"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Đổi sân/giờ
                      </button>
                    </div>
                  )}
                </div>
              );
            }
          )}
        </div>
      )}

      {scoringTarget && (
        <ScoreModal
          match={scoringTarget.match}
          teamAName={scoringTarget.teamA}
          teamBName={scoringTarget.teamB}
          rule={
            scoringTarget.isFinal
              ? tournament.events.find((e) => e.id === scoringTarget.eventId)!
                  .finalRule
              : tournament.events.find((e) => e.id === scoringTarget.eventId)!
                  .qualifyingRule
          }
          onSave={handleSaveScore}
          onClose={() => setScoringTarget(null)}
        />
      )}

      {editingSchedule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Chỉnh sửa lịch thi đấu
              </h3>
              <button
                onClick={() => setEditingSchedule(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Hệ thống tự kiểm tra không để trùng giờ, trùng sân hoặc trùng VĐV.
            </p>

            <form
              onSubmit={handleSaveScheduleCheckFirst}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="text-xs font-semibold text-slate-600">
                  Sân thi đấu
                </label>
                <select
                  value={editingSchedule.court}
                  onChange={(e) => {
                    setScheduleError('');
                    setEditingSchedule({
                      ...editingSchedule,
                      court: Number(e.target.value),
                    });
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {Array.from(
                    { length: tournament.courtCount },
                    (_, i) => i + 1
                  ).map((c) => (
                    <option key={c} value={c}>
                      Sân {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">
                  Giờ thi đấu (HH:MM)
                </label>
                <input
                  type="time"
                  value={editingSchedule.time}
                  onChange={(e) => {
                    setScheduleError('');
                    setEditingSchedule({
                      ...editingSchedule,
                      time: e.target.value,
                    });
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>

              {scheduleError && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">
                  {scheduleError}
                </p>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white"
              >
                Lưu lịch thi đấu
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
