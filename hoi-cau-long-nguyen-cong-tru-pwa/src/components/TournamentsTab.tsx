import React, { useState } from 'react';
import {
  Calendar,
  MapPin,
  Plus,
  Shuffle,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  DEFAULT_FINAL_RULE,
  DEFAULT_QUALIFYING_RULE,
  FORMAT_LABELS,
} from '../constants/defaults';
import { useApp } from '../context/AppContext';
import { generateEventMatches } from '../logic/bracket';
import { generateAutoPairs, getRankScore } from '../logic/pairing';
import { autoScheduleTournament } from '../logic/scheduler';
import { announceDrawResult } from '../services/announcer';
import type {
  EntryPair,
  EventCategory,
  ScoringRule,
  Tournament,
  TournamentEvent,
  TournamentFormat,
} from '../types';
import { ConfirmModal } from './ConfirmModal';

interface TournamentsTabProps {
  selectedTournamentId: string;
  onSelectTournament: (id: string) => void;
  onGoToSchedule: () => void;
}

export const TournamentsTab: React.FC<TournamentsTabProps> = ({
  selectedTournamentId,
  onSelectTournament,
  onGoToSchedule,
}) => {
  const { role, db, publicDb, commitAdminChange, showToast } = useApp();

  // Tạo giải mới
  const [createOpen, setCreateOpen] = useState(false);
  const [tName, setTName] = useState('');
  const [tDate, setTDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [tLocation, setTLocation] = useState('Sân cầu lông Nguyễn Công Trứ');
  const [tCourts, setTCourts] = useState(3);
  const [tStartTime, setTStartTime] = useState('07:30');
  const [tDuration, setTDuration] = useState(20);

  // Thêm nội dung
  const [addEventOpen, setAddEventOpen] = useState(false);
  const [evCat, setEvCat] = useState<EventCategory>('mens_doubles');
  const [evFormat, setEvFormat] = useState<TournamentFormat>('group_knockout');
  const [evGroupCount, setEvGroupCount] = useState(2);
  const [evAdvance, setEvAdvance] = useState(2);
  const [qualRule, setQualRule] = useState<ScoringRule>(DEFAULT_QUALIFYING_RULE);
  const [finalRule, setFinalRule] = useState<ScoringRule>(DEFAULT_FINAL_RULE);

  // Thêm cặp thủ công
  const [manualEventId, setManualEventId] = useState<string | null>(null);
  const [manualAthA, setManualAthA] = useState('');
  const [manualAthB, setManualAthB] = useState('');

  // Xác nhận xóa / bốc thăm lại
  const [confirmDeleteT, setConfirmDeleteT] = useState<string | null>(null);
  const [confirmRedrawEv, setConfirmRedrawEv] = useState<{
    tournamentId: string;
    eventId: string;
  } | null>(null);

  const tournaments = publicDb.tournaments;
  const activePub =
    tournaments.find((t) => t.id === selectedTournamentId) || tournaments[0];
  const activeAdmin = db?.tournaments.find((t) => t.id === activePub?.id);

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim()) return;
    const now = new Date().toISOString();
    const newT: Tournament = {
      id: crypto.randomUUID(),
      name: tName.trim(),
      date: tDate,
      location: tLocation.trim() || 'Sân cầu lông Nguyễn Công Trứ',
      courtCount: Math.max(1, Number(tCourts) || 2),
      startTime: tStartTime || '07:30',
      matchDurationMin: Math.max(10, Number(tDuration) || 20),
      status: 'ongoing',
      events: [],
      createdAt: now,
      updatedAt: now,
    };
    await commitAdminChange(
      (prev) => ({
        ...prev,
        tournaments: [newT, ...prev.tournaments],
      }),
      `Tạo giải ${newT.name}`
    );
    onSelectTournament(newT.id);
    setTName('');
    setCreateOpen(false);
    showToast(`Đã tạo giải "${newT.name}"`, 'success');
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAdmin) return;
    const newEv: TournamentEvent = {
      id: crypto.randomUUID(),
      category: evCat,
      format: evFormat,
      groupCount: evFormat === 'group_knockout' ? evGroupCount : undefined,
      advancePerGroup: evFormat === 'group_knockout' ? evAdvance : undefined,
      qualifyingRule: { ...qualRule },
      finalRule: { ...finalRule },
      entries: [],
      matches: [],
    };
    await commitAdminChange(
      (prev) => ({
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id === activeAdmin.id
            ? {
                ...t,
                events: [...t.events, newEv],
                updatedAt: new Date().toISOString(),
              }
            : t
        ),
      }),
      `Thêm nội dung ${CATEGORY_LABELS[evCat]}`
    );
    setAddEventOpen(false);
    showToast(`Đã thêm nội dung ${CATEGORY_LABELS[evCat]}`, 'success');
  };

  const handleAutoPair = async (
    eventId: string,
    mode: 'auto_balanced' | 'random'
  ) => {
    if (!db || !activeAdmin) return;
    const ev = activeAdmin.events.find((e) => e.id === eventId);
    if (!ev) return;

    const { entries, unpaired } = generateAutoPairs(
      db.athletes,
      ev.category,
      db.settings,
      mode
    );
    if (entries.length === 0) {
      showToast('Không đủ VĐV hợp lệ để ghép cặp cho nội dung này', 'error');
      return;
    }

    await commitAdminChange(
      (prev) => ({
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id !== activeAdmin.id
            ? t
            : {
                ...t,
                events: t.events.map((item) =>
                  item.id === eventId ? { ...item, entries, matches: [] } : item
                ),
                updatedAt: new Date().toISOString(),
              }
        ),
      }),
      `Ghép cặp ${CATEGORY_LABELS[ev.category]}`
    );

    if (mode === 'random') {
      const names = entries.map((e) => e.displayName).join('; ');
      void announceDrawResult(
        CATEGORY_LABELS[ev.category],
        `Danh sách cặp đấu: ${names}`
      );
    }

    showToast(
      `Đã tạo ${entries.length} cặp/VĐV${
        unpaired.length > 0 ? ` (dư ${unpaired.length} VĐV lẻ)` : ''
      }`,
      'success'
    );
  };

  const handleAddManualEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !activeAdmin || !manualEventId) return;
    const ev = activeAdmin.events.find((x) => x.id === manualEventId);
    if (!ev) return;

    const isSingles =
      ev.category === 'mens_singles' || ev.category === 'womens_singles';
    const athA = db.athletes.find((a) => a.id === manualAthA);
    const athB = db.athletes.find((a) => a.id === manualAthB);

    if (!athA || (!isSingles && !athB)) {
      showToast('Vui lòng chọn đủ VĐV', 'error');
      return;
    }
    if (!isSingles && athA.id === athB?.id) {
      showToast('Hai VĐV trong một cặp phải khác nhau', 'error');
      return;
    }

    const newEntry: EntryPair = isSingles
      ? {
          id: crypto.randomUUID(),
          displayName: athA.fullName,
          athleteIds: [athA.id],
          totalRankScore: getRankScore(athA.rankId, db.settings),
        }
      : {
          id: crypto.randomUUID(),
          displayName: `${athA.fullName} - ${athB!.fullName}`,
          athleteIds: [athA.id, athB!.id],
          totalRankScore:
            getRankScore(athA.rankId, db.settings) +
            getRankScore(athB!.rankId, db.settings),
        };

    await commitAdminChange(
      (prev) => ({
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id !== activeAdmin.id
            ? t
            : {
                ...t,
                events: t.events.map((item) =>
                  item.id === manualEventId
                    ? { ...item, entries: [...item.entries, newEntry] }
                    : item
                ),
              }
        ),
      }),
      `Thêm cặp thủ công ${newEntry.displayName}`
    );
    setManualEventId(null);
    setManualAthA('');
    setManualAthB('');
  };

  const handleToggleSeed = async (eventId: string, entryId: string) => {
    if (!activeAdmin) return;
    await commitAdminChange(
      (prev) => ({
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id !== activeAdmin.id
            ? t
            : {
                ...t,
                events: t.events.map((ev) => {
                  if (ev.id !== eventId) return ev;
                  const maxSeed = Math.max(
                    0,
                    ...ev.entries.map((e) => e.seed || 0)
                  );
                  return {
                    ...ev,
                    entries: ev.entries.map((e) =>
                      e.id === entryId
                        ? { ...e, seed: e.seed ? undefined : maxSeed + 1 }
                        : e
                    ),
                  };
                }),
              }
        ),
      }),
      'Cập nhật hạt giống'
    );
  };

  const handleRemoveEntry = async (eventId: string, entryId: string) => {
    if (!activeAdmin) return;
    await commitAdminChange(
      (prev) => ({
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id !== activeAdmin.id
            ? t
            : {
                ...t,
                events: t.events.map((ev) =>
                  ev.id !== eventId
                    ? ev
                    : {
                        ...ev,
                        entries: ev.entries.filter((e) => e.id !== entryId),
                      }
                ),
              }
        ),
      }),
      'Xóa cặp thi đấu'
    );
  };

  const runDrawAndSchedule = async (tournamentId: string, eventId: string) => {
    let drawnSummary = '';
    let categoryLabel = '';
    await commitAdminChange((prev) => {
      const targetT = prev.tournaments.find((t) => t.id === tournamentId);
      if (!targetT) return prev;

      const updatedT: Tournament = {
        ...targetT,
        events: targetT.events.map((ev) => {
          if (ev.id !== eventId) return ev;
          categoryLabel = CATEGORY_LABELS[ev.category];
          const { entries, matches } = generateEventMatches(ev);
          drawnSummary = entries
            .map(
              (e) =>
                `${e.displayName}${e.groupId ? ` vào bảng ${e.groupId}` : ''}`
            )
            .join(', ');
          return { ...ev, entries, matches };
        }),
      };

      const scheduledT = autoScheduleTournament(updatedT);
      return {
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id === tournamentId ? scheduledT : t
        ),
      };
    }, 'Chia bảng, bốc thăm & xếp lịch tự động');

    if (drawnSummary) {
      void announceDrawResult(categoryLabel, drawnSummary);
    }
    showToast('Đã chia bảng & xếp lịch thi đấu thành công', 'success');
  };

  const handleDrawClick = (tournamentId: string, ev: TournamentEvent) => {
    if (ev.entries.length < 2) {
      showToast('Cần ít nhất 2 đội/VĐV để tạo lịch đấu', 'error');
      return;
    }
    if (ev.matches.length > 0) {
      setConfirmRedrawEv({ tournamentId, eventId: ev.id });
    } else {
      void runDrawAndSchedule(tournamentId, ev.id);
    }
  };

  return (
    <div className="space-y-3 pb-24">
      {/* Chọn giải đấu */}
      <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Giải đấu</h2>
          {role === 'admin' && (
            <button
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white active:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Tạo giải mới
            </button>
          )}
        </div>

        {tournaments.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Chưa có giải đấu nào được tạo.
          </p>
        ) : (
          <div className="no-scrollbar mt-2.5 flex gap-2 overflow-x-auto pb-1">
            {tournaments.map((t) => (
              <button
                key={t.id}
                onClick={() => onSelectTournament(t.id)}
                className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  t.id === activePub?.id
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>
        )}

        {activePub && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-medium">
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                {activePub.date} • Bắt đầu {activePub.startTime} (
                {activePub.courtCount} sân)
              </div>
              <div className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                {activePub.location}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={onGoToSchedule}
                className="rounded-xl bg-emerald-50 px-3 py-1.5 font-bold text-emerald-700"
              >
                Xem lịch đấu →
              </button>
              {role === 'admin' && (
                <button
                  onClick={() => setConfirmDeleteT(activePub.id)}
                  className="rounded-xl p-1.5 text-rose-500 hover:bg-rose-50"
                  title="Xóa giải"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Danh sách nội dung trong giải */}
      {activePub && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-bold text-slate-800">
              Nội dung thi đấu ({activePub.events.length})
            </h3>
            {role === 'admin' && (
              <button
                onClick={() => setAddEventOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-emerald-700 shadow-sm ring-1 ring-emerald-200"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm nội dung
              </button>
            )}
          </div>

          {activePub.events.map((ev) => {
            const adminEv = activeAdmin?.events.find((e) => e.id === ev.id);
            return (
              <div
                key={ev.id}
                className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-200/80"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      {CATEGORY_LABELS[ev.category]}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {FORMAT_LABELS[ev.format]} • {ev.entries.length} đội/VĐV •{' '}
                      {ev.matches.filter((m) => !m.isBye).length} trận
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Vòng loại: {ev.qualifyingRule.sets} séc{' '}
                      {ev.qualifyingRule.pointsToWin}đ • Chung kết:{' '}
                      {ev.finalRule.sets} séc {ev.finalRule.pointsToWin}đ
                    </p>
                  </div>
                </div>

                {/* Danh sách cặp đấu */}
                {ev.entries.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5">
                    {ev.entries.map((entry, idx) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between rounded-xl bg-slate-50 px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="font-mono text-[11px] text-slate-400">
                            {idx + 1}.
                          </span>
                          <span className="truncate font-semibold text-slate-800">
                            {entry.displayName}
                          </span>
                          {entry.groupId && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              Bảng {entry.groupId}
                            </span>
                          )}
                          {entry.seed && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              HG {entry.seed}
                            </span>
                          )}
                        </div>

                        {role === 'admin' && (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              onClick={() =>
                                void handleToggleSeed(ev.id, entry.id)
                              }
                              className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                                entry.seed
                                  ? 'bg-amber-200 text-amber-900'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {entry.seed ? 'Bỏ HG' : 'Hạt giống'}
                            </button>
                            <button
                              onClick={() =>
                                void handleRemoveEntry(ev.id, entry.id)
                              }
                              className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Nút thao tác BTC */}
                {role === 'admin' && adminEv && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                    <button
                      onClick={() => void handleAutoPair(ev.id, 'auto_balanced')}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-200"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                      Ghép tự động
                    </button>
                    <button
                      onClick={() => void handleAutoPair(ev.id, 'random')}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-200"
                    >
                      <Shuffle className="h-3.5 w-3.5 text-sky-600" />
                      Bốc cặp ngẫu nhiên
                    </button>
                    <button
                      onClick={() => setManualEventId(ev.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-200"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Thêm tay
                    </button>
                    <button
                      onClick={() => handleDrawClick(activePub.id, adminEv)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white active:bg-emerald-700"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Chia bảng & Xếp lịch
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal tạo giải mới */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Tạo giải đấu mới</h3>
              <button onClick={() => setCreateOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateTournament} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">
                  Tên giải đấu
                </label>
                <input
                  type="text"
                  required
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="VD: Giải Cầu Lông Nội Bộ Quý 4/2026"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    Ngày thi đấu
                  </label>
                  <input
                    type="date"
                    value={tDate}
                    onChange={(e) => setTDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    Giờ bắt đầu
                  </label>
                  <input
                    type="time"
                    value={tStartTime}
                    onChange={(e) => setTStartTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">
                  Địa điểm
                </label>
                <input
                  type="text"
                  value={tLocation}
                  onChange={(e) => setTLocation(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    Số sân
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={tCourts}
                    onChange={(e) => setTCourts(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    Phút / trận
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={60}
                    value={tDuration}
                    onChange={(e) => setTDuration(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white"
              >
                Tạo giải đấu
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal thêm nội dung & chỉnh luật điểm */}
      {addEventOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Thêm nội dung thi đấu</h3>
              <button onClick={() => setAddEventOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddEvent} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">
                  Nội dung
                </label>
                <select
                  value={evCat}
                  onChange={(e) => setEvCat(e.target.value as EventCategory)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">
                  Thể thức
                </label>
                <select
                  value={evFormat}
                  onChange={(e) =>
                    setEvFormat(e.target.value as TournamentFormat)
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {Object.entries(FORMAT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              {evFormat === 'group_knockout' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-semibold text-slate-600">
                      Số bảng
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={8}
                      value={evGroupCount}
                      onChange={(e) => setEvGroupCount(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">
                      Đội vào vòng trong/bảng
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={4}
                      value={evAdvance}
                      onChange={(e) => setEvAdvance(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-slate-50 p-3 space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  Luật điểm Vòng loại
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-500">Số séc</label>
                    <select
                      value={qualRule.sets}
                      onChange={(e) =>
                        setQualRule({
                          ...qualRule,
                          sets: Number(e.target.value) as 1 | 3,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    >
                      <option value={1}>1 séc</option>
                      <option value={3}>3 séc</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Điểm thắng</label>
                    <input
                      type="number"
                      value={qualRule.pointsToWin}
                      onChange={(e) =>
                        setQualRule({
                          ...qualRule,
                          pointsToWin: Number(e.target.value) || 21,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Tối đa</label>
                    <input
                      type="number"
                      value={qualRule.maxPoints}
                      onChange={(e) =>
                        setQualRule({
                          ...qualRule,
                          maxPoints: Number(e.target.value) || 30,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3 space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  Luật điểm Chung kết
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-500">Số séc</label>
                    <select
                      value={finalRule.sets}
                      onChange={(e) =>
                        setFinalRule({
                          ...finalRule,
                          sets: Number(e.target.value) as 1 | 3,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    >
                      <option value={1}>1 séc</option>
                      <option value={3}>3 séc</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Điểm thắng</label>
                    <input
                      type="number"
                      value={finalRule.pointsToWin}
                      onChange={(e) =>
                        setFinalRule({
                          ...finalRule,
                          pointsToWin: Number(e.target.value) || 15,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Tối đa</label>
                    <input
                      type="number"
                      value={finalRule.maxPoints}
                      onChange={(e) =>
                        setFinalRule({
                          ...finalRule,
                          maxPoints: Number(e.target.value) || 30,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white"
              >
                Lưu nội dung
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal thêm cặp thủ công */}
      {manualEventId && db && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Thêm cặp / VĐV thủ công</h3>
              <button onClick={() => setManualEventId(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddManualEntry} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">
                  Vận động viên 1
                </label>
                <select
                  value={manualAthA}
                  onChange={(e) => setManualAthA(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  required
                >
                  <option value="">-- Chọn VĐV --</option>
                  {db.athletes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName} ({a.code} - Trình {a.rankId})
                    </option>
                  ))}
                </select>
              </div>
              {(() => {
                const ev = activeAdmin?.events.find(
                  (e) => e.id === manualEventId
                );
                const isSingles =
                  ev?.category === 'mens_singles' ||
                  ev?.category === 'womens_singles';
                if (isSingles) return null;
                return (
                  <div>
                    <label className="text-xs font-semibold text-slate-600">
                      Vận động viên 2
                    </label>
                    <select
                      value={manualAthB}
                      onChange={(e) => setManualAthB(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      required
                    >
                      <option value="">-- Chọn VĐV --</option>
                      {db.athletes.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.fullName} ({a.code} - Trình {a.rankId})
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })()}
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white"
              >
                Thêm vào nội dung
              </button>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDeleteT)}
        title="Xác nhận xóa giải đấu"
        message="Toàn bộ lịch thi đấu và kết quả của giải đấu này sẽ bị xóa vĩnh viễn. Bạn có chắc muốn tiếp tục?"
        confirmLabel="Xóa giải"
        onConfirm={() => {
          const id = confirmDeleteT!;
          setConfirmDeleteT(null);
          void commitAdminChange(
            (prev) => ({
              ...prev,
              tournaments: prev.tournaments.filter((t) => t.id !== id),
            }),
            'Xóa giải đấu'
          );
          showToast('Đã xóa giải đấu', 'info');
        }}
        onCancel={() => setConfirmDeleteT(null)}
      />

      <ConfirmModal
        open={Boolean(confirmRedrawEv)}
        title="Xác nhận bốc thăm & xếp lịch lại"
        message="Nội dung này đã có lịch thi đấu. Nếu bốc thăm lại, toàn bộ tỉ số và lịch hiện tại của nội dung sẽ bị tạo mới."
        confirmLabel="Bốc thăm lại"
        danger={false}
        onConfirm={() => {
          const target = confirmRedrawEv!;
          setConfirmRedrawEv(null);
          void runDrawAndSchedule(target.tournamentId, target.eventId);
        }}
        onCancel={() => setConfirmRedrawEv(null)}
      />
    </div>
  );
};
