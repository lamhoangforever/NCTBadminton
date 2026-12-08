import React, { useRef, useState } from 'react';
import {
  Download,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  announceTest,
  getAnnouncerConfig,
  saveAnnouncerConfig,
} from '../services/announcer';
import { exportBackupJson, parseBackupJson } from '../services/athleteIo';
import type { ClubDatabase, PairingMode, RankConfig } from '../types';
import { ConfirmModal } from './ConfirmModal';

export const SettingsTab: React.FC = () => {
  const { db, commitAdminChange, showToast } = useApp();
  const [announcerCfg, setAnnouncerCfg] = useState(getAnnouncerConfig);
  const [newRankId, setNewRankId] = useState('');
  const [newRankName, setNewRankName] = useState('');
  const [newRankScore, setNewRankScore] = useState(1);

  const [ruleA, setRuleA] = useState('A');
  const [ruleB, setRuleB] = useState('C');

  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRestore, setPendingRestore] = useState<ClubDatabase | null>(
    null
  );

  if (!db) return null;

  const ranks = [...db.settings.ranks].sort((a, b) => a.order - b.order);

  const updateRank = async (id: string, patch: Partial<RankConfig>) => {
    await commitAdminChange(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ranks: prev.settings.ranks.map((r) =>
            r.id === id ? { ...r, ...patch } : r
          ),
        },
      }),
      `Cập nhật trình ${id}`
    );
  };

  const handleAddRank = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = newRankId.trim().toUpperCase();
    if (!id) return;
    if (ranks.some((r) => r.id === id)) {
      showToast(`Mã trình "${id}" đã tồn tại`, 'error');
      return;
    }
    const maxOrder = Math.max(0, ...ranks.map((r) => r.order));
    await commitAdminChange(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ranks: [
            ...prev.settings.ranks,
            {
              id,
              name: newRankName.trim() || `Trình ${id}`,
              score: Number(newRankScore) || 1,
              order: maxOrder + 1,
            },
          ],
        },
      }),
      `Thêm trình ${id}`
    );
    setNewRankId('');
    setNewRankName('');
    showToast(`Đã thêm trình ${id}`, 'success');
  };

  const handleRemoveRank = async (id: string) => {
    if (ranks.length <= 1) {
      showToast('Phải giữ ít nhất 1 trình độ', 'error');
      return;
    }
    await commitAdminChange(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ranks: prev.settings.ranks.filter((r) => r.id !== id),
        },
      }),
      `Xóa trình ${id}`
    );
  };

  const handleToggleRule = async () => {
    if (!ruleA || !ruleB) return;
    const exists = db.settings.allowedPairs.some(
      (p) =>
        (p.rankA === ruleA && p.rankB === ruleB) ||
        (p.rankA === ruleB && p.rankB === ruleA)
    );
    if (exists) {
      showToast('Quy tắc ghép trình này đã tồn tại', 'info');
      return;
    }
    await commitAdminChange(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          allowedPairs: [
            ...prev.settings.allowedPairs,
            { rankA: ruleA, rankB: ruleB },
          ],
        },
      }),
      `Thêm quy tắc ghép ${ruleA}-${ruleB}`
    );
  };

  const handleRestoreSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await parseBackupJson(file);
      setPendingRestore(parsed);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'File sao lưu không hợp lệ',
        'error'
      );
    }
  };

  const confirmRestore = async () => {
    if (!pendingRestore) return;
    const data = pendingRestore;
    setPendingRestore(null);
    await commitAdminChange(
      (prev) => ({
        ...data,
        version: prev.version,
      }),
      'Khôi phục toàn bộ dữ liệu từ file JSON'
    );
    showToast('Đã khôi phục dữ liệu thành công', 'success');
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Loa thông báo */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Volume2 className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">
              Loa thông báo giải đấu
            </h2>
          </div>
          <button
            onClick={() => void announceTest()}
            className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white active:bg-emerald-700"
          >
            Thử loa
          </button>
        </div>

        <div className="mt-3 space-y-2.5 text-sm">
          <label className="flex items-center justify-between">
            <span className="text-slate-700">Bật phát âm thanh thông báo</span>
            <input
              type="checkbox"
              checked={announcerCfg.enabled}
              onChange={(e) => {
                const next = { ...announcerCfg, enabled: e.target.checked };
                setAnnouncerCfg(next);
                saveAnnouncerConfig(next);
              }}
              className="h-4 w-4 text-emerald-600"
            />
          </label>
          <label className="flex items-center justify-between">
            <span className="text-slate-700">Phát chuông "Ting-Tong" trước khi đọc</span>
            <input
              type="checkbox"
              checked={announcerCfg.playChime}
              onChange={(e) => {
                const next = { ...announcerCfg, playChime: e.target.checked };
                setAnnouncerCfg(next);
                saveAnnouncerConfig(next);
              }}
              className="h-4 w-4 text-emerald-600"
            />
          </label>
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-700">Tốc độ đọc ({announcerCfg.rate}x)</span>
            <input
              type="range"
              min="0.7"
              max="1.3"
              step="0.1"
              value={announcerCfg.rate}
              onChange={(e) => {
                const next = {
                  ...announcerCfg,
                  rate: Number(e.target.value),
                };
                setAnnouncerCfg(next);
                saveAnnouncerConfig(next);
              }}
              className="w-36 accent-emerald-600"
            />
          </div>
        </div>
      </div>

      {/* Cấu hình trình độ & Ghép cặp */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
        <h2 className="text-base font-bold text-slate-900">
          Cấu hình Trình độ & Ghép cặp
        </h2>

        <div className="mt-3 space-y-2">
          {ranks.map((r) => (
            <div
              key={r.id}
              className="flex items-center gap-2 rounded-xl bg-slate-50 p-2"
            >
              <span className="w-9 text-center font-mono text-xs font-bold text-emerald-800">
                {r.id}
              </span>
              <input
                type="text"
                value={r.name}
                onChange={(e) =>
                  void updateRank(r.id, { name: e.target.value })
                }
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium"
              />
              <input
                type="number"
                value={r.score}
                onChange={(e) =>
                  void updateRank(r.id, { score: Number(e.target.value) || 0 })
                }
                className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center text-xs font-bold"
                title="Điểm trình"
              />
              <button
                onClick={() => void handleRemoveRank(r.id)}
                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                title="Xóa trình"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}

          <form onSubmit={handleAddRank} className="flex gap-2 pt-1">
            <input
              type="text"
              placeholder="Mã (I)"
              value={newRankId}
              onChange={(e) => setNewRankId(e.target.value)}
              className="w-16 rounded-xl border border-slate-300 px-2.5 py-2 text-xs uppercase"
            />
            <input
              type="text"
              placeholder="Tên trình mới..."
              value={newRankName}
              onChange={(e) => setNewRankName(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
            />
            <input
              type="number"
              value={newRankScore}
              onChange={(e) => setNewRankScore(Number(e.target.value))}
              className="w-16 rounded-xl border border-slate-300 px-2 py-2 text-center text-xs"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>
        </div>

        <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
          <label className="flex items-center justify-between text-sm">
            <span className="font-medium text-slate-800">
              Cho phép đánh chéo giới (Nam/Nữ ghép chéo)
            </span>
            <input
              type="checkbox"
              checked={db.settings.allowCrossGender}
              onChange={(e) =>
                void commitAdminChange(
                  (prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      allowCrossGender: e.target.checked,
                    },
                  }),
                  'Cập nhật đánh chéo giới'
                )
              }
              className="h-4 w-4 text-emerald-600"
            />
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-600">
              Chế độ ghép cặp tự động
            </label>
            <select
              value={db.settings.pairingMode}
              onChange={(e) =>
                void commitAdminChange(
                  (prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      pairingMode: e.target.value as PairingMode,
                    },
                  }),
                  'Đổi chế độ ghép cặp'
                )
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="balanced_score">
                Ghép lệch trình sao cho tổng điểm cân bằng
              </option>
              <option value="same_rank">Chỉ ghép VĐV cùng trình</option>
              <option value="custom_rules">
                Theo quy tắc trình ghép trình do Admin thiết lập
              </option>
            </select>
          </div>

          {db.settings.pairingMode === 'custom_rules' && (
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-700">
                Thiết lập trình nào được ghép với trình nào:
              </p>
              <div className="mt-2 flex items-center gap-2">
                <select
                  value={ruleA}
                  onChange={(e) => setRuleA(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  {ranks.map((r) => (
                    <option key={r.id} value={r.id}>
                      Trình {r.id}
                    </option>
                  ))}
                </select>
                <span className="text-xs font-bold">+</span>
                <select
                  value={ruleB}
                  onChange={(e) => setRuleB(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  {ranks.map((r) => (
                    <option key={r.id} value={r.id}>
                      Trình {r.id}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => void handleToggleRule()}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                >
                  Thêm
                </button>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {db.settings.allowedPairs.map((p, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800"
                  >
                    {p.rankA} + {p.rankB}
                    <button
                      onClick={() =>
                        void commitAdminChange(
                          (prev) => ({
                            ...prev,
                            settings: {
                              ...prev.settings,
                              allowedPairs: prev.settings.allowedPairs.filter(
                                (_, i) => i !== idx
                              ),
                            },
                          }),
                          'Xóa quy tắc ghép'
                        )
                      }
                      className="text-emerald-900 hover:text-rose-600"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sao lưu & Khôi phục JSON */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-600" />
          <h2 className="text-base font-bold text-slate-900">
            An toàn dữ liệu (JSON)
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Sao lưu toàn bộ danh sách VĐV, cấu hình và giải đấu ra file JSON để
          khôi phục khi cần.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            onClick={() => exportBackupJson(db)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white active:bg-emerald-700"
          >
            <Download className="h-4 w-4" />
            Sao lưu JSON
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleRestoreSelect}
          />
          <button
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-700 active:bg-slate-100"
          >
            <Upload className="h-4 w-4" />
            Khôi phục JSON
          </button>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingRestore)}
        title="Xác nhận khôi phục dữ liệu"
        message="Khôi phục từ file JSON sẽ thay thế toàn bộ danh sách VĐV, cài đặt và giải đấu hiện tại. Bạn có chắc muốn tiếp tục?"
        confirmLabel="Khôi phục ngay"
        onConfirm={() => void confirmRestore()}
        onCancel={() => setPendingRestore(null)}
      />
    </div>
  );
};
