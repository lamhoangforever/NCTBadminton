import * as XLSX from 'xlsx';
import type { Athlete, ClubDatabase, Gender, RankConfig } from '../types';

export interface ParsedAthleteRow {
  rowNumber: number;
  code: string;
  fullName: string;
  gender: Gender | null;
  genderRaw: string;
  rankId: string;
  active: boolean;
  errors: string[];
  duplicateType: 'none' | 'code' | 'name' | 'both' | 'in_file';
  matchedAthleteId?: string;
}

export function normalizeGender(raw: string): Gender | null {
  const v = raw.trim().toLowerCase();
  if (['nam', 'm', 'male', 'trai'].includes(v)) return 'M';
  if (['nữ', 'nu', 'f', 'female', 'gái', 'gai'].includes(v)) return 'F';
  return null;
}

export function genderLabel(g: Gender): string {
  return g === 'M' ? 'Nam' : 'Nữ';
}

export function normalizeText(str: string): string {
  return str.trim().replace(/\s+/g, ' ');
}

export function exportAthletesToFile(
  athletes: Athlete[],
  ranks: RankConfig[],
  format: 'xlsx' | 'csv',
  filenamePrefix = 'danh-sach-vdv-nct'
): void {
  const rankMap = new Map(ranks.map((r) => [r.id, r]));
  const rows = athletes.map((a) => ({
    'Mã VĐV': a.code,
    'Họ và tên': a.fullName,
    'Giới tính': genderLabel(a.gender),
    'Trình độ': a.rankId,
    'Tên trình': rankMap.get(a.rankId)?.name || a.rankId,
    'Trạng thái': a.active ? 'Đang hoạt động' : 'Tạm nghỉ',
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'DanhSachVDV');

  const dateTag = new Date().toISOString().slice(0, 10);
  if (format === 'xlsx') {
    XLSX.writeFile(wb, `${filenamePrefix}-${dateTag}.xlsx`);
  } else {
    const csv = XLSX.utils.sheet_to_csv(ws);
    // Thêm UTF-8 BOM để Excel hiển thị chuẩn tiếng Việt có dấu
    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;',
    });
    triggerDownload(blob, `${filenamePrefix}-${dateTag}.csv`);
  }
}

export function downloadAthleteTemplate(format: 'xlsx' | 'csv'): void {
  const sampleRows = [
    {
      'Mã VĐV': 'NCT001',
      'Họ và tên': 'Nguyễn Văn An',
      'Giới tính': 'Nam',
      'Trình độ': 'A',
      'Trạng thái': 'Đang hoạt động',
    },
    {
      'Mã VĐV': 'NCT002',
      'Họ và tên': 'Trần Thị Bình',
      'Giới tính': 'Nữ',
      'Trình độ': 'C',
      'Trạng thái': 'Đang hoạt động',
    },
    {
      'Mã VĐV': 'NCT003',
      'Họ và tên': 'Lê Minh Cường',
      'Giới tính': 'Nam',
      'Trình độ': 'B',
      'Trạng thái': 'Đang hoạt động',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'MauNhapVDV');

  if (format === 'xlsx') {
    XLSX.writeFile(wb, 'mau-nhap-vdv-nguyen-cong-tru.xlsx');
  } else {
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;',
    });
    triggerDownload(blob, 'mau-nhap-vdv-nguyen-cong-tru.csv');
  }
}

function getField(row: Record<string, unknown>, keys: string[]): string {
  for (const k of Object.keys(row)) {
    const normKey = k.trim().toLowerCase();
    if (keys.some((target) => normKey === target || normKey.includes(target))) {
      return String(row[k] ?? '').trim();
    }
  }
  return '';
}

export async function parseAthleteImportFile(
  file: File,
  existingAthletes: Athlete[],
  ranks: RankConfig[]
): Promise<ParsedAthleteRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', codepage: 65001 });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    wb.Sheets[firstSheet],
    { defval: '' }
  );

  const validRankIds = new Set(ranks.map((r) => r.id.toUpperCase()));
  const rankByName = new Map(
    ranks.map((r) => [r.name.trim().toLowerCase(), r.id])
  );

  const existingByCode = new Map(
    existingAthletes.map((a) => [a.code.trim().toUpperCase(), a])
  );
  const existingByName = new Map(
    existingAthletes.map((a) => [normalizeText(a.fullName).toLowerCase(), a])
  );

  const seenCodesInFile = new Set<string>();

  return rawRows.map((raw, idx) => {
    const rowNumber = idx + 2; // Hàng 1 là tiêu đề
    const code = getField(raw, ['mã vđv', 'ma vdv', 'mã', 'code', 'id']).toUpperCase();
    const fullName = normalizeText(
      getField(raw, ['họ và tên', 'ho va ten', 'họ tên', 'ho ten', 'tên', 'name'])
    );
    const genderRaw = getField(raw, ['giới tính', 'gioi tinh', 'gender', 'sex']);
    const rankRaw = getField(raw, ['trình độ', 'trinh do', 'trình', 'rank', 'hạng']);
    const statusRaw = getField(raw, ['trạng thái', 'trang thai', 'active', 'status']).toLowerCase();

    const errors: string[] = [];
    if (!code) errors.push('Thiếu Mã VĐV');
    if (!fullName) errors.push('Thiếu Họ và tên');

    const gender = normalizeGender(genderRaw);
    if (!gender) errors.push('Giới tính phải là Nam hoặc Nữ');

    let rankId = rankRaw.trim().toUpperCase();
    if (!validRankIds.has(rankId)) {
      const mapped = rankByName.get(rankRaw.trim().toLowerCase());
      if (mapped) {
        rankId = mapped;
      } else {
        errors.push(`Trình độ "${rankRaw || '(trống)'}" không có trong cấu hình`);
      }
    }

    const active =
      statusRaw === '' ||
      !['tạm nghỉ', 'nghi', 'inactive', '0', 'false', 'không'].includes(statusRaw);

    let duplicateType: ParsedAthleteRow['duplicateType'] = 'none';
    let matchedAthleteId: string | undefined;

    if (code && seenCodesInFile.has(code)) {
      duplicateType = 'in_file';
      errors.push(`Trùng mã "${code}" ngay trong file nhập`);
    } else if (code) {
      seenCodesInFile.add(code);
      const byCode = existingByCode.get(code);
      const byName = fullName ? existingByName.get(fullName.toLowerCase()) : undefined;
      if (byCode && byName && byCode.id === byName.id) {
        duplicateType = 'both';
        matchedAthleteId = byCode.id;
      } else if (byCode) {
        duplicateType = 'code';
        matchedAthleteId = byCode.id;
      } else if (byName) {
        duplicateType = 'name';
        matchedAthleteId = byName.id;
      }
    }

    return {
      rowNumber,
      code,
      fullName,
      gender,
      genderRaw,
      rankId,
      active,
      errors,
      duplicateType,
      matchedAthleteId,
    };
  });
}

export function applyImportedAthletes(
  existing: Athlete[],
  rows: ParsedAthleteRow[],
  duplicateStrategy: 'merge' | 'replace' | 'skip'
): Athlete[] {
  const now = new Date().toISOString();
  const validRows = rows.filter((r) => r.errors.length === 0 && r.gender !== null);

  if (duplicateStrategy === 'replace') {
    // Thay thế hoàn toàn danh sách bằng dữ liệu mới hợp lệ (hoặc giữ ID nếu khớp mã)
    const mapByCode = new Map(existing.map((a) => [a.code.toUpperCase(), a]));
    return validRows.map((r) => {
      const old = mapByCode.get(r.code.toUpperCase());
      return {
        id: old?.id || crypto.randomUUID(),
        code: r.code,
        fullName: r.fullName,
        gender: r.gender!,
        rankId: r.rankId,
        active: r.active,
        createdAt: old?.createdAt || now,
        updatedAt: now,
      };
    });
  }

  const next = [...existing];
  const indexById = new Map(next.map((a, i) => [a.id, i]));

  for (const r of validRows) {
    if (r.matchedAthleteId && indexById.has(r.matchedAthleteId)) {
      if (duplicateStrategy === 'skip') continue;
      // Gộp: cập nhật thông tin mới vào VĐV trùng
      const idx = indexById.get(r.matchedAthleteId)!;
      next[idx] = {
        ...next[idx],
        code: r.code,
        fullName: r.fullName,
        gender: r.gender!,
        rankId: r.rankId,
        active: r.active,
        updatedAt: now,
      };
    } else {
      const newAthlete: Athlete = {
        id: crypto.randomUUID(),
        code: r.code,
        fullName: r.fullName,
        gender: r.gender!,
        rankId: r.rankId,
        active: r.active,
        createdAt: now,
        updatedAt: now,
      };
      next.push(newAthlete);
      indexById.set(newAthlete.id, next.length - 1);
    }
  }

  return next;
}

export function exportBackupJson(db: ClubDatabase): void {
  const json = JSON.stringify(db, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const dateTag = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `sao-luu-hoi-cau-long-nct-${dateTag}.json`);
}

export async function parseBackupJson(file: File): Promise<ClubDatabase> {
  const text = await file.text();
  const parsed = JSON.parse(text) as ClubDatabase;
  if (
    !parsed ||
    typeof parsed.version !== 'number' ||
    !parsed.settings ||
    !Array.isArray(parsed.athletes) ||
    !Array.isArray(parsed.tournaments)
  ) {
    throw new Error('File sao lưu JSON không đúng định dạng hệ thống');
  }
  return parsed;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
