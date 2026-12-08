import * as XLSX from 'xlsx';
import { CATEGORY_LABELS } from '../constants/defaults';
import { computeStandings } from '../logic/scoring';
import type { PublicTournament } from '../types';

export function exportTournamentToExcel(tournament: PublicTournament): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Lịch thi đấu & Kết quả
  const scheduleRows: Record<string, string | number>[] = [];
  for (const ev of tournament.events) {
    const entryMap = new Map(ev.entries.map((e) => [e.id, e.displayName]));
    for (const m of ev.matches) {
      if (m.isBye) continue;
      const teamA = m.entryAId ? entryMap.get(m.entryAId) || 'Chờ xác định' : 'Chờ xác định';
      const teamB = m.entryBId ? entryMap.get(m.entryBId) || 'Chờ xác định' : 'Chờ xác định';
      const score =
        m.status === 'walkover'
          ? 'Bỏ cuộc'
          : m.sets.map((s) => `${s.a}-${s.b}`).join(', ') || '-';
      const winner = m.winnerId ? entryMap.get(m.winnerId) || '' : '';

      scheduleRows.push({
        'Nội dung': CATEGORY_LABELS[ev.category],
        'Vòng / Bảng': m.roundName,
        'Sân': m.court ? `Sân ${m.court}` : '-',
        'Giờ': m.scheduledTime || '-',
        'Đội A': teamA,
        'Đội B': teamB,
        'Tỉ số': score,
        'Đội thắng': winner,
        'Trạng thái':
          m.status === 'completed'
            ? 'Đã xong'
            : m.status === 'walkover'
              ? 'Bỏ cuộc'
              : m.status === 'playing'
                ? 'Đang đấu'
                : 'Chờ đấu',
      });
    }
  }

  const wsSchedule = XLSX.utils.json_to_sheet(
    scheduleRows.length > 0
      ? scheduleRows
      : [{ 'Thông báo': 'Chưa có lịch thi đấu' }]
  );
  XLSX.utils.book_append_sheet(wb, wsSchedule, 'LichVaKetQua');

  // Sheet 2: Bảng xếp hạng
  const standingRows: Record<string, string | number>[] = [];
  for (const ev of tournament.events) {
    if (ev.format === 'knockout') continue;
    const groups = Array.from(
      new Set(ev.entries.map((e) => e.groupId || 'CHUNG'))
    ).sort();

    for (const g of groups) {
      const gEntries =
        g === 'CHUNG'
          ? ev.entries
          : ev.entries.filter((e) => e.groupId === g);
      const gMatches =
        g === 'CHUNG'
          ? ev.matches.filter((m) => m.stage === 'group')
          : ev.matches.filter((m) => m.stage === 'group' && m.groupId === g);
      const rows = computeStandings(gEntries, gMatches);

      for (const r of rows) {
        standingRows.push({
          'Nội dung': CATEGORY_LABELS[ev.category],
          'Bảng': g === 'CHUNG' ? 'Vòng tròn' : `Bảng ${g}`,
          'Hạng': r.rank,
          'Đội / VĐV': r.displayName,
          'Trận': r.played,
          'Thắng': r.wins,
          'Thua': r.losses,
          'HS Séc': r.setDiff,
          'HS Điểm': r.pointDiff,
          'Ghi chú': r.tieBreakNote || '',
        });
      }
    }
  }

  if (standingRows.length > 0) {
    const wsStanding = XLSX.utils.json_to_sheet(standingRows);
    XLSX.utils.book_append_sheet(wb, wsStanding, 'BangXepHang');
  }

  const safeName = tournament.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  XLSX.writeFile(wb, `lich-ket-qua-${safeName || 'giai-dau'}.xlsx`);
}

export function exportTournamentToPdfPrint(
  tournament: PublicTournament,
  clubName: string
): void {
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) {
    alert('Trình duyệt đang chặn cửa sổ bật lên. Vui lòng cho phép popup để xuất PDF.');
    return;
  }

  const sectionsHtml = tournament.events
    .map((ev) => {
      const entryMap = new Map(ev.entries.map((e) => [e.id, e.displayName]));
      const rowsHtml = ev.matches
        .filter((m) => !m.isBye)
        .map((m) => {
          const teamA = m.entryAId ? entryMap.get(m.entryAId) || 'Chờ' : 'Chờ';
          const teamB = m.entryBId ? entryMap.get(m.entryBId) || 'Chờ' : 'Chờ';
          const score =
            m.status === 'walkover'
              ? 'Bỏ cuộc'
              : m.sets.map((s) => `${s.a}-${s.b}`).join(', ') || '-';
          const winner = m.winnerId ? entryMap.get(m.winnerId) || '' : '';
          return `<tr>
            <td>${m.roundName}</td>
            <td>${m.court ? `Sân ${m.court}` : '-'}</td>
            <td>${m.scheduledTime || '-'}</td>
            <td>${teamA}</td>
            <td>${teamB}</td>
            <td><strong>${score}</strong></td>
            <td>${winner}</td>
          </tr>`;
        })
        .join('');

      return `
        <h2>${CATEGORY_LABELS[ev.category]}</h2>
        <table>
          <thead>
            <tr>
              <th>Vòng / Bảng</th>
              <th>Sân</th>
              <th>Giờ</th>
              <th>Đội A</th>
              <th>Đội B</th>
              <th>Tỉ số</th>
              <th>Thắng</th>
            </tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="7">Chưa có trận đấu</td></tr>'}</tbody>
        </table>
      `;
    })
    .join('');

  win.document.write(`<!doctype html>
  <html lang="vi">
  <head>
    <meta charset="utf-8" />
    <title>${tournament.name} - Lịch & Kết quả</title>
    <style>
      body { font-family: Arial, Helvetica, sans-serif; padding: 20px; color: #0f172a; }
      h1 { margin: 0 0 4px 0; font-size: 20px; color: #047857; }
      .meta { font-size: 13px; color: #475569; margin-bottom: 16px; }
      h2 { font-size: 15px; margin: 18px 0 8px 0; border-left: 4px solid #059669; padding-left: 8px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 14px; }
      th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
      th { background: #f1f5f9; }
      @media print { body { padding: 0; } }
    </style>
  </head>
  <body>
    <h1>${clubName} — ${tournament.name}</h1>
    <div class="meta">Ngày: ${tournament.date} • Địa điểm: ${tournament.location} • Số sân: ${tournament.courtCount}</div>
    ${sectionsHtml}
    <script>window.onload = () => { window.print(); };</script>
  </body>
  </html>`);
  win.document.close();
}
