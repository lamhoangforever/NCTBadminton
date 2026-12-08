import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit2,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  applyImportedAthletes,
  downloadAthleteTemplate,
  exportAthletesToFile,
  genderLabel,
  parseAthleteImportFile,
  type ParsedAthleteRow,
} from '../services/athleteIo';
import type { Athlete, Gender } from '../types';
import { ConfirmModal } from './ConfirmModal';

export const AthletesTab: React.FC = () => {
  const { db, commitAdminChange, showToast } = useApp();
  const [search, setSearch] = useState('');
  const [filterRank, setFilterRank] = useState<string>('ALL');
  const [filterGender, setFilterGender] = useState<'ALL' | Gender>('ALL');

  // Form thêm / sửa VĐV
  const [editing, setEditing] = useState<Athlete | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [code, setCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<Gender>('M');
  const [rankId, setRankId] = useState('C');
  const [active, setActive] = useState(true);

  // Xác nhận xóa
  const [deleteTarget, setDeleteTarget] = useState<Athlete | null>(null);

  // Nhập file Excel/CSV
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importRows, setImportRows] = useState<ParsedAthleteRow[] | null>(null);
  const [duplicateStrategy, setDuplicateStrategy] = useState<
    'merge' | 'replace' | 'skip'
  >('merge');

  if (!db) return null;

  const ranks = useMemo(
    () => [...db.settings.ranks].sort((a, b) => a.order - b.order),
    [db.settings.ranks]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.athletes.filter((a) => {
      if (filterRank !== 'ALL' && a.rankId !== filterRank) return false;
      if (filterGender !== 'ALL' && a.gender !== filterGender) return false;
      if (q) {
        return (
          a.code.toLowerCase().includes(q) ||
          a.fullName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [db.athletes, filterGender, filterRank, search]);

  const openCreateForm = () => {
    const nextNum = db.athletes.length + 1;
    setEditing(null);
    setCode(`NCT${String(nextNum).padStart(3, '0')}`);
    setFullName('');
    setGender('M');
    setRankId(ranks[Math.min(2, ranks.length - 1)]?.id || 'C');
    setActive(true);
    setFormOpen(true);
  };

  const openEditForm = (a: Athlete) => {
    setEditing(a);
    setCode(a.code);
    setFullName(a.fullName);
    setGender(a.gender);
    setRankId(a.rankId);
    setActive(a.active);
    setFormOpen(true);
  };

  const handleSaveAthlete = async (e: React.FormEvent) => {
    e.preventDefault();
    const normCode = code.trim().toUpperCase();
    const normName = fullName.trim().replace(/\s+/g, ' ');
    if (!normCode || !normName) {
      showToast('Vui lòng nhập đủ Mã VĐV và Họ tên', 'error');
      return;
    }

    const dupCode = db.athletes.find(
      (a) => a.code.toUpperCase() === normCode && a.id !== editing?.id
    );
    if (dupCode) {
      showToast(`Mã VĐV "${normCode}" đã tồn tại`, 'error');
      return;
    }

    const now = new Date().toISOString();
    await commitAdminChange((prev) => {
      if (editing) {
        return {
          ...prev,
          athletes: prev.athletes.map((a) =>
            a.id === editing.id
              ? {
                  ...a,
                  code: normCode,
                  fullName: normName,
                  gender,
                  rankId,
                  active,
                  updatedAt: now,
                }
              : a
          ),
        };
      }
      const created: Athlete = {
        id: crypto.randomUUID(),
        code: normCode,
        fullName: normName,
        gender,
        rankId,
        active,
        createdAt: now,
        updatedAt: now,
      };
      return {
        ...prev,
        athletes: [...prev.athletes, created],
      };
    }, editing ? `Sửa VĐV ${normName}` : `Thêm VĐV ${normName}`);

    setFormOpen(false);
    showToast(editing ? 'Đã cập nhật VĐV' : 'Đã thêm VĐV mới', 'success');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    await commitAdminChange(
      (prev) => ({
        ...prev,
        athletes: prev.athletes.filter((a) => a.id !== target.id),
      }),
      `Xóa VĐV ${target.fullName}`
    );
    showToast(`Đã xóa VĐV ${target.fullName}`, 'info');
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await parseAthleteImportFile(file, db.athletes, ranks);
      if (parsed.length === 0) {
        showToast('File không có dữ liệu VĐV', 'error');
        return;
      }
      setImportRows(parsed);
    } catch {
      showToast('Không thể đọc file. Hãy dùng đúng file Excel/CSV mẫu.', 'error');
    }
  };

  const handleApplyImport = async () => {
    if (!importRows) return;
    const validCount = importRows.filter((r) => r.errors.length === 0).length;
    if (validCount === 0) {
      showToast('Không có dòng nào hợp lệ để nhập', 'error');
      return;
    }

    await commitAdminChange(
      (prev) => ({
        ...prev,
        athletes: applyImportedAthletes(
          prev.athletes,
          importRows,
          duplicateStrategy
        ),
      }),
      `Nhập ${validCount} VĐV từ file`
    );
    setImportRows(null);
    showToast(`Đã nhập thành công ${validCount} dòng hợp lệ`, 'success');
  };

  const dupCount =
    importRows?.filter(
      (r) => r.duplicateType !== 'none' && r.duplicateType !== 'in_file'
    ).length || 0;
  const errCount = importRows?.filter((r) => r.errors.length > 0).length || 0;

  return (
    <div className="space-y-3 pb-24">
      {/* Thanh công cụ trên */}
      <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Danh sách Vận động viên ({db.athletes.length})
            </h2>
            <p className="text-xs text-slate-500">
              Chỉ Ban tổ chức nhìn thấy mã, giới tính và trình độ
            </p>
          </div>
          <button
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm active:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            Thêm VĐV
          </button>
        </div>

        {/* Tìm kiếm & Lọc */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="relative sm:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã hoặc họ tên..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:col-span-2">
            <select
              value={filterRank}
              onChange={(e) => setFilterRank(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="ALL">Tất cả trình độ</option>
              {ranks.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.score}đ)
                </option>
              ))}
            </select>
            <select
              value={filterGender}
              onChange={(e) => setFilterGender(e.target.value as 'ALL' | Gender)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="ALL">Tất cả giới tính</option>
              <option value="M">Nam</option>
              <option value="F">Nữ</option>
            </select>
          </div>
        </div>

        {/* Nhập / Xuất Excel & CSV */}
        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={handleFileSelected}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-200"
          >
            <Upload className="h-3.5 w-3.5" />
            Nhập Excel/CSV
          </button>
          <button
            onClick={() => downloadAthleteTemplate('xlsx')}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            File mẫu (.xlsx)
          </button>
          <button
            onClick={() => exportAthletesToFile(db.athletes, ranks, 'xlsx')}
            className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 active:bg-emerald-100"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất Excel
          </button>
          <button
            onClick={() => exportAthletesToFile(db.athletes, ranks, 'csv')}
            className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 active:bg-emerald-100"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất CSV
          </button>
        </div>
      </div>

      {/* Danh sách VĐV */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm ring-1 ring-slate-200/80">
          Chưa có vận động viên nào khớp bộ lọc.
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-200/80"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                    {a.code}
                  </span>
                  <span className="truncate text-sm font-bold text-slate-900">
                    {a.fullName}
                  </span>
                  {!a.active && (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                      Tạm nghỉ
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      a.gender === 'M'
                        ? 'bg-sky-50 text-sky-700'
                        : 'bg-pink-50 text-pink-700'
                    }`}
                  >
                    {genderLabel(a.gender)}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                    Trình {a.rankId}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => openEditForm(a)}
                  className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 active:bg-slate-200"
                  aria-label="Sửa"
                >
                  <Edit2 className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setDeleteTarget(a)}
                  className="rounded-xl p-2 text-rose-500 hover:bg-rose-50 active:bg-rose-100"
                  aria-label="Xóa"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal thêm/sửa VĐV */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? 'Cập nhật Vận động viên' : 'Thêm Vận động viên mới'}
              </h3>
              <button
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAthlete} className="mt-4 space-y-3">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    Mã VĐV
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase focus:border-emerald-500 focus:outline-none"
                    required
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-xs font-semibold text-slate-600">
                    Họ và tên
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    Giới tính
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="M">Nam</option>
                    <option value="F">Nữ</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    Trình độ
                  </label>
                  <select
                    value={rankId}
                    onChange={(e) => setRankId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  >
                    {ranks.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.score}đ)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                Đang hoạt động (tham gia thi đấu)
              </label>

              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white active:bg-emerald-700"
              >
                {editing ? 'Lưu thay đổi' : 'Thêm vào danh sách'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal xem trước nhập Excel/CSV */}
      {importRows && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3">
          <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-2xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Xem trước dữ liệu nhập ({importRows.length} dòng)
                </h3>
                <p className="text-xs text-slate-500">
                  Lỗi: {errCount} dòng • Trùng dữ liệu hiện có: {dupCount} dòng
                </p>
              </div>
              <button
                onClick={() => setImportRows(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {dupCount > 0 && (
              <div className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">
                  Phát hiện {dupCount} VĐV trùng mã hoặc họ tên. Chọn cách xử lý:
                </p>
                <div className="mt-2 flex flex-wrap gap-3">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="dupStrategy"
                      checked={duplicateStrategy === 'merge'}
                      onChange={() => setDuplicateStrategy('merge')}
                    />
                    Gộp (Cập nhật thông tin mới)
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="dupStrategy"
                      checked={duplicateStrategy === 'skip'}
                      onChange={() => setDuplicateStrategy('skip')}
                    />
                    Bỏ qua dòng trùng
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="dupStrategy"
                      checked={duplicateStrategy === 'replace'}
                      onChange={() => setDuplicateStrategy('replace')}
                    />
                    Thay thế toàn bộ danh sách
                  </label>
                </div>
              </div>
            )}

            <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
              {importRows.map((row) => (
                <div
                  key={row.rowNumber}
                  className={`rounded-xl border p-2.5 text-xs ${
                    row.errors.length > 0
                      ? 'border-rose-200 bg-rose-50'
                      : row.duplicateType !== 'none'
                        ? 'border-amber-200 bg-amber-50/70'
                        : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>
                      Dòng {row.rowNumber}: {row.code || '?'} —{' '}
                      {row.fullName || '(trống)'}
                    </span>
                    <span>
                      {row.gender ? genderLabel(row.gender) : row.genderRaw} •
                      Trình {row.rankId || '?'}
                    </span>
                  </div>
                  {row.errors.length > 0 && (
                    <p className="mt-1 font-medium text-rose-700">
                      Lỗi: {row.errors.join('; ')}
                    </p>
                  )}
                  {row.errors.length === 0 && row.duplicateType !== 'none' && (
                    <p className="mt-1 text-amber-800">
                      Trùng với dữ liệu hiện tại (
                      {row.duplicateType === 'code'
                        ? 'trùng mã'
                        : row.duplicateType === 'name'
                          ? 'trùng họ tên'
                          : 'trùng mã & tên'}
                      )
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
              <button
                onClick={() => setImportRows(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                onClick={() => void handleApplyImport()}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white"
              >
                Nhập dòng hợp lệ
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa vận động viên"
        message={`Bạn có chắc muốn xóa VĐV "${deleteTarget?.fullName}" (${deleteTarget?.code})? Thao tác này không thể hoàn tác.`}
        confirmLabel="Xóa VĐV"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
