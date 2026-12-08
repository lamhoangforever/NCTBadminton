import type { ClubDatabase, PublicDatabase } from '../types';

const TOKEN_KEY = 'nct_admin_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Bỏ qua nếu storage bị chặn
  }
}

function authHeaders(): Record<string, string> {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function loginWithPin(pin: string): Promise<{ ok: boolean; token?: string; error?: string }> {
  const res = await fetch('/api/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  const data = await res.json();
  if (!res.ok) {
    return { ok: false, error: data.error || 'Đăng nhập thất bại' };
  }
  if (data.token) {
    setStoredToken(data.token);
  }
  return { ok: true, token: data.token };
}

export async function checkAuthValid(): Promise<boolean> {
  const token = getStoredToken();
  if (!token) return false;
  try {
    const res = await fetch('/api/auth', {
      headers: authHeaders(),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data.authenticated);
  } catch {
    // Khi offline vẫn giữ token cục bộ
    return true;
  }
}

export async function fetchRemoteVersion(): Promise<{
  version: number;
  updatedAt: string;
  etag: string;
}> {
  const res = await fetch('/api/version', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Không thể kiểm tra phiên bản máy chủ');
  }
  return res.json();
}

export interface FetchStateResult {
  unchanged: boolean;
  role: 'admin' | 'viewer';
  etag: string;
  version?: number;
  data?: ClubDatabase | PublicDatabase;
}

export async function fetchRemoteState(
  clientVersion?: number,
  clientRole?: 'admin' | 'viewer'
): Promise<FetchStateResult> {
  const params = new URLSearchParams();
  if (typeof clientVersion === 'number') {
    params.set('version', String(clientVersion));
  }
  if (clientRole) {
    params.set('role', clientRole);
  }
  const qs = params.toString();
  const res = await fetch(`/api/state${qs ? `?${qs}` : ''}`, {
    headers: authHeaders(),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Không thể tải dữ liệu từ máy chủ');
  }
  return res.json();
}

export interface SaveStateResult {
  ok: boolean;
  conflict?: boolean;
  unauthorized?: boolean;
  etag?: string;
  data?: ClubDatabase;
  serverState?: ClubDatabase;
  serverEtag?: string;
  error?: string;
}

export async function saveRemoteState(
  data: ClubDatabase,
  expectedVersion: number,
  expectedEtag: string
): Promise<SaveStateResult> {
  const res = await fetch('/api/state', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({
      data,
      expectedVersion,
      expectedEtag,
    }),
  });

  const payload = await res.json().catch(() => ({}));

  if (res.status === 401) {
    return {
      ok: false,
      unauthorized: true,
      error: payload.error || 'Phiên đăng nhập Ban tổ chức đã hết hạn',
    };
  }

  if (res.status === 409) {
    return {
      ok: false,
      conflict: true,
      serverState: payload.serverState,
      serverEtag: payload.serverEtag || '',
      error: payload.error || 'Xung đột dữ liệu với thiết bị khác',
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      error: payload.error || 'Lỗi khi lưu dữ liệu lên máy chủ',
    };
  }

  return {
    ok: true,
    etag: payload.etag || '',
    data: payload.data,
  };
}
