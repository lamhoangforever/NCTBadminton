import React, { useState } from 'react';
import { Flag, Minus, Plus, Volume2, X } from 'lucide-react';
import { evaluateMatchSets } from '../logic/scoring';
import { announceMatchResult } from '../services/announcer';
import type { Match, ScoringRule, SetScore } from '../types';

interface ScoreModalProps {
  match: Match;
  teamAName: string;
  teamBName: string;
  rule: ScoringRule;
  onSave: (
    sets: SetScore[],
    winnerId: string | null,
    status: 'completed' | 'walkover',
    walkoverWinner?: 'A' | 'B'
  ) => Promise<void>;
  onClose: () => void;
}

export const ScoreModal: React.FC<ScoreModalProps> = ({
  match,
  teamAName,
  teamBName,
  rule,
  onSave,
  onClose,
}) => {
  const [sets, setSets] = useState<SetScore[]>(() => {
    if (match.sets.length > 0) return match.sets.map((s) => ({ ...s }));
    return [{ a: 0, b: 0 }];
  });
  const [announceAfterSave, setAnnounceAfterSave] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const updatePoint = (setIdx: number, side: 'a' | 'b', delta: number) => {
    setSets((prev) =>
      prev.map((s, idx) =>
        idx === setIdx
          ? { ...s, [side]: Math.max(0, Math.min(rule.maxPoints, s[side] + delta)) }
          : s
      )
    );
    setError('');
  };

  const setDirectPoint = (setIdx: number, side: 'a' | 'b', value: string) => {
    const num = Math.max(0, Math.min(rule.maxPoints, Number(value) || 0));
    setSets((prev) =>
      prev.map((s, idx) => (idx === setIdx ? { ...s, [side]: num } : s))
    );
    setError('');
  };

  const addSet = () => {
    if (sets.length < rule.sets) {
      setSets([...sets, { a: 0, b: 0 }]);
    }
  };

  const removeLastSet = () => {
    if (sets.length > 1) {
      setSets(sets.slice(0, -1));
    }
  };

  const handleSave = async () => {
    const check = evaluateMatchSets(sets, rule);
    if (!check.valid || !check.winnerSide) {
      setError(check.reason || 'Tỉ số không hợp lệ');
      return;
    }
    const winnerId =
      check.winnerSide === 'A' ? match.entryAId : match.entryBId;
    const winnerName = check.winnerSide === 'A' ? teamAName : teamBName;

    setSaving(true);
    await onSave(sets, winnerId, 'completed');
    setSaving(false);

    if (announceAfterSave) {
      const scoreText = sets.map((s) => `${s.a} ${s.b}`).join(', ');
      void announceMatchResult(teamAName, teamBName, winnerName, scoreText);
    }
    onClose();
  };

  const handleWalkover = async (winnerSide: 'A' | 'B') => {
    const winnerId = winnerSide === 'A' ? match.entryAId : match.entryBId;
    const winnerName = winnerSide === 'A' ? teamAName : teamBName;
    setSaving(true);
    await onSave([], winnerId, 'walkover', winnerSide);
    setSaving(false);
    if (announceAfterSave) {
      void announceMatchResult(
        teamAName,
        teamBName,
        winnerName,
        'đối thủ bỏ cuộc'
      );
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Nhập điểm trận đấu
            </h3>
            <p className="text-xs text-slate-500">
              {match.roundName} • Luật: {rule.sets} séc, {rule.pointsToWin} điểm
              {rule.winByTwo ? ` (cách 2, tối đa ${rule.maxPoints})` : ''}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {sets.map((s, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200 bg-slate-50 p-3"
            >
              <div className="mb-2 text-center text-xs font-bold uppercase tracking-wide text-slate-500">
                Séc {idx + 1}
              </div>

              {/* Đội A */}
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900">
                  {teamAName}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updatePoint(idx, 'a', -1)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 active:bg-slate-100"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={s.a}
                    onChange={(e) => setDirectPoint(idx, 'a', e.target.value)}
                    className="h-10 w-14 rounded-xl border border-slate-300 bg-white text-center text-lg font-extrabold text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => updatePoint(idx, 'a', 1)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm active:bg-emerald-700"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Đội B */}
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900">
                  {teamBName}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updatePoint(idx, 'b', -1)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 active:bg-slate-100"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={s.b}
                    onChange={(e) => setDirectPoint(idx, 'b', e.target.value)}
                    className="h-10 w-14 rounded-xl border border-slate-300 bg-white text-center text-lg font-extrabold text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => updatePoint(idx, 'b', 1)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm active:bg-emerald-700"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}

          {rule.sets > 1 && (
            <div className="flex gap-2">
              {sets.length < rule.sets && (
                <button
                  type="button"
                  onClick={addSet}
                  className="flex-1 rounded-xl border border-dashed border-emerald-400 py-2 text-xs font-semibold text-emerald-700"
                >
                  + Thêm séc {sets.length + 1}
                </button>
              )}
              {sets.length > 1 && (
                <button
                  type="button"
                  onClick={removeLastSet}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
                >
                  Xóa séc cuối
                </button>
              )}
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">
              {error}
            </p>
          )}

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={announceAfterSave}
              onChange={(e) => setAnnounceAfterSave(e.target.checked)}
              className="h-4 w-4 rounded text-emerald-600"
            />
            <Volume2 className="h-4 w-4 text-emerald-600" />
            Phát loa thông báo kết quả sau khi lưu
          </label>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm active:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'Đang lưu...' : 'Lưu kết quả'}
          </button>

          {/* Xử lý bỏ cuộc */}
          <div className="border-t border-slate-100 pt-3">
            <p className="mb-2 flex items-center gap-1 text-xs font-semibold text-slate-500">
              <Flag className="h-3.5 w-3.5" />
              Xử lý bỏ cuộc (Walkover):
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleWalkover('A')}
                className="truncate rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs font-semibold text-amber-800 active:bg-amber-100"
              >
                {teamAName} thắng
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleWalkover('B')}
                className="truncate rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs font-semibold text-amber-800 active:bg-amber-100"
              >
                {teamBName} thắng
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
