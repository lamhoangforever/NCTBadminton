import crypto from 'node:crypto';
import { getStore } from '@netlify/blobs';
import type { ClubDatabase, PublicDatabase } from '../../src/types';
import { createInitialDatabase } from '../../src/constants/defaults';

const STORE_NAME = 'badminton-nct-store';
const DB_KEY = 'club-db';

export function getAdminPin(): string {
  return process.env.ADMIN_PIN || '123456';
}

function getSecret(): string {
  return process.env.SESSION_SECRET || `nct-secret-${getAdminPin()}`;
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function createAdminToken(): string {
  const payload = {
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 ngày
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifyAdminToken(authHeader: string | null): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSecret())
    .update(body)
    .digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (parsed.role !== 'admin' || typeof parsed.exp !== 'number') return false;
    return Date.now() < parsed.exp;
  } catch {
    return false;
  }
}

export function getStrongStore() {
  return getStore({ name: STORE_NAME, consistency: 'strong' });
}

export async function readDatabaseStrong(): Promise<{
  data: ClubDatabase;
  etag: string;
}> {
  const store = getStrongStore();
  const res = await store.getWithMetadata(DB_KEY, { type: 'json' });
  if (!res || !res.data) {
    const initial = createInitialDatabase();
    await store.setJSON(DB_KEY, initial);
    const created = await store.getWithMetadata(DB_KEY, { type: 'json' });
    return {
      data: (created?.data as ClubDatabase) || initial,
      etag: created?.etag || '',
    };
  }
  return {
    data: res.data as ClubDatabase,
    etag: res.etag || '',
  };
}

export async function writeDatabaseConditional(
  nextData: ClubDatabase,
  expectedEtag: string
): Promise<{ modified: boolean; etag?: string }> {
  const store = getStrongStore();
  const latest = await store.getWithMetadata(DB_KEY, { type: 'json' });
  if (expectedEtag && latest?.etag && latest.etag !== expectedEtag) {
    return { modified: false };
  }
  const latestData = latest?.data as ClubDatabase | undefined;
  if (latestData && latestData.version !== nextData.version - 1) {
    return { modified: false };
  }
  await store.setJSON(DB_KEY, nextData);
  const after = await store.getWithMetadata(DB_KEY, { type: 'json' });
  return { modified: true, etag: after?.etag || '' };
}

/**
 * Lọc bỏ hoàn toàn thông tin VĐV (mã, họ tên gốc, giới tính, trình độ, điểm trình)
 * khi trả dữ liệu cho Người xem.
 */
export function toPublicDatabase(db: ClubDatabase): PublicDatabase {
  return {
    version: db.version,
    updatedAt: db.updatedAt,
    clubName: db.settings.clubName,
    tournaments: db.tournaments.map((t) => ({
      id: t.id,
      name: t.name,
      date: t.date,
      location: t.location,
      courtCount: t.courtCount,
      startTime: t.startTime,
      matchDurationMin: t.matchDurationMin,
      status: t.status,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      events: t.events.map((ev) => ({
        id: ev.id,
        category: ev.category,
        format: ev.format,
        groupCount: ev.groupCount,
        advancePerGroup: ev.advancePerGroup,
        qualifyingRule: ev.qualifyingRule,
        finalRule: ev.finalRule,
        entries: ev.entries.map((entry) => ({
          id: entry.id,
          displayName: entry.displayName,
          seed: entry.seed,
          groupId: entry.groupId,
        })),
        matches: ev.matches,
      })),
    })),
  };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}
