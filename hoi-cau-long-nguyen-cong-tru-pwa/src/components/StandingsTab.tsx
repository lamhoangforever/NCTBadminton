import React, { useState } from 'react';
import { Award, Info, Trophy } from 'lucide-react';
import { CATEGORY_LABELS } from '../constants/defaults';
import { computeStandings } from '../logic/scoring';
import type { PublicTournament } from '../types';

interface StandingsTabProps {
  tournament: PublicTournament | null;
}

export const StandingsTab: React.FC<StandingsTabProps> = ({ tournament }) => {
  const [selectedEventId, setSelectedEventId] = useState<string>('');

  if (!tournament || tournament.events.length === 0) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm ring-1 ring-slate-200">
        Chưa có dữ liệu bảng xếp hạng hoặc nhánh đấu.
      </div>
    );
  }

  const activeEvent =
    tournament.events.find((e) => e.id === selectedEventId) ||
    tournament.events[0];

  const entryMap = new Map(activeEvent.entries.map((e) => [e.id, e.displayName]));

  const groupIds = Array.from(
    new Set(activeEvent.entries.map((e) => e.groupId || 'CHUNG'))
  ).sort();

  const knockoutMatches = activeEvent.matches.filter(
    (m) => m.stage === 'knockout'
  );
  const rounds = Array.from(
    new Set(knockoutMatches.map((m) => m.round))
  ).sort((a, b) => a - b);

  return (
    <div className="space-y-3 pb-24">
      {/* Chọn nội dung */}
      <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-200/80">
        <label className="block text-xs font-semibold text-slate-500">
          Nội dung thi đấu
        </label>
        <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
          {tournament.events.map((ev) => (
            <button
              key={ev.id}
              onClick={() => setSelectedEventId(ev.id)}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                ev.id === activeEvent.id
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {CATEGORY_LABELS[ev.category]}
            </button>
          ))}
        </div>
      </div>

      {/* Bảng xếp hạng (Vòng tròn hoặc Vòng bảng) */}
      {activeEvent.format !== 'knockout' && (
        <div className="space-y-3">
          {groupIds.map((gId) => {
            const gEntries =
              gId === 'CHUNG'
                ? activeEvent.entries
                : activeEvent.entries.filter((e) => e.groupId === gId);
            const gMatches =
              gId === 'CHUNG'
                ? activeEvent.matches.filter((m) => m.stage === 'group')
                : activeEvent.matches.filter(
                    (m) => m.stage === 'group' && m.groupId === gId
                  );
            const standings = computeStandings(gEntries, gMatches);

            return (
              <div
                key={gId}
                className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/80"
              >
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3.5 py-2.5">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <Award className="h-4 w-4 text-emerald-600" />
                    {gId === 'CHUNG' ? 'Bảng xếp hạng' : `Bảng ${gId}`}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-2 py-2">Đội / VĐV</th>
                        <th className="px-2 py-2 text-center">Tr</th>
                        <th className="px-2 py-2 text-center">T</th>
                        <th className="px-2 py-2 text-center">HS Séc</th>
                        <th className="px-3 py-2 text-center">HS Điểm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {standings.map((row) => (
                        <tr key={row.entryId} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 font-bold text-slate-700">
                            {row.rank}
                          </td>
                          <td className="px-2 py-2.5 font-semibold text-slate-900">
                            <div>{row.displayName}</div>
                            {row.tieBreakNote && (
                              <div className="text-[10px] font-normal text-amber-700">
                                {row.tieBreakNote}
                              </div>
                            )}
                          </td>
                          <td className="px-2 py-2.5 text-center text-slate-600">
                            {row.played}
                          </td>
                          <td className="px-2 py-2.5 text-center font-bold text-emerald-700">
                            {row.wins}
                          </td>
                          <td className="px-2 py-2.5 text-center font-medium text-slate-700">
                            {row.setDiff > 0 ? `+${row.setDiff}` : row.setDiff}
                          </td>
                          <td className="px-3 py-2.5 text-center font-medium text-slate-700">
                            {row.pointDiff > 0
                              ? `+${row.pointDiff}`
                              : row.pointDiff}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}

          <div className="flex items-start gap-2 rounded-2xl bg-sky-50 p-3 text-xs leading-relaxed text-sky-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
            <div>
              <strong>Quy tắc xếp hạng:</strong> (1) Số trận thắng → (2) Hiệu số
              séc → (3) Hiệu số điểm → (4) Đối đầu trực tiếp. Khi{' '}
              <strong>3 đội trở lên bằng số trận thắng</strong>, hệ thống tính
              hiệu số toàn bảng kết hợp bảng con đối đầu (thắng, hiệu số séc, hiệu
              số điểm giữa các đội đồng hạng).
            </div>
          </div>
        </div>
      )}

      {/* Nhánh Loại trực tiếp */}
      {rounds.length > 0 && (
        <div className="space-y-3">
          <h3 className="flex items-center gap-1.5 px-1 text-sm font-bold text-slate-900">
            <Trophy className="h-4 w-4 text-amber-500" />
            Nhánh loại trực tiếp
          </h3>

          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
            {rounds.map((r) => {
              const rMatches = knockoutMatches
                .filter((m) => m.round === r)
                .sort(
                  (a, b) => (a.bracketPosition || 0) - (b.bracketPosition || 0)
                );
              const rLabel = rMatches[0]?.roundName || `Vòng ${r}`;

              return (
                <div key={r} className="w-64 shrink-0 space-y-2.5">
                  <div className="rounded-xl bg-emerald-50 px-3 py-1.5 text-center text-xs font-bold text-emerald-800">
                    {rLabel}
                  </div>
                  {rMatches.map((m) => {
                    const nameA = m.entryAId
                      ? entryMap.get(m.entryAId) || 'Chờ xác định'
                      : m.isBye
                        ? 'BYE'
                        : 'Chờ đội thắng';
                    const nameB = m.entryBId
                      ? entryMap.get(m.entryBId) || 'Chờ xác định'
                      : m.isBye
                        ? 'BYE'
                        : 'Chờ đội thắng';

                    return (
                      <div
                        key={m.id}
                        className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200/80"
                      >
                        <div className="flex items-center justify-between text-[10px] font-medium text-slate-400">
                          <span>
                            {m.isBye
                              ? 'Đặc cách'
                              : m.court
                                ? `Sân ${m.court} • ${m.scheduledTime}`
                                : 'Chưa xếp lịch'}
                          </span>
                        </div>
                        <div className="mt-1.5 space-y-1">
                          <div
                            className={`flex items-center justify-between text-xs ${
                              m.winnerId && m.winnerId === m.entryAId
                                ? 'font-extrabold text-emerald-700'
                                : 'font-semibold text-slate-700'
                            }`}
                          >
                            <span className="truncate">{nameA}</span>
                            <span className="ml-2 shrink-0">
                              {m.sets.map((s) => s.a).join('/')}
                            </span>
                          </div>
                          <div
                            className={`flex items-center justify-between text-xs ${
                              m.winnerId && m.winnerId === m.entryBId
                                ? 'font-extrabold text-emerald-700'
                                : 'font-semibold text-slate-700'
                            }`}
                          >
                            <span className="truncate">{nameB}</span>
                            <span className="ml-2 shrink-0">
                              {m.sets.map((s) => s.b).join('/')}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
