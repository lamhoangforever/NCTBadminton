import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createInitialDatabase } from '../constants/defaults';
import {
  checkAuthValid,
  fetchRemoteState,
  fetchRemoteVersion,
  getStoredToken,
  loginWithPin,
  saveRemoteState,
  setStoredToken,
} from '../services/api';
import type {
  ClubDatabase,
  PendingMutation,
  PublicDatabase,
  SyncStatus,
} from '../types';

const CACHE_DATA_KEY = 'nct_cached_data';
const CACHE_ROLE_KEY = 'nct_cached_role';
const CACHE_ETAG_KEY = 'nct_cached_etag';
const QUEUE_KEY = 'nct_offline_queue';

export interface ConflictInfo {
  serverState: ClubDatabase;
  serverEtag: string;
  localAttempt: ClubDatabase;
  description: string;
}

interface AppContextValue {
  role: 'admin' | 'viewer';
  isOnline: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  pendingCount: number;
  conflict: ConflictInfo | null;
  db: ClubDatabase | null; // Chỉ có khi role === 'admin'
  publicDb: PublicDatabase;
  loading: boolean;
  toast: { message: string; type: 'success' | 'error' | 'info' } | null;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  loginAdmin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  logoutAdmin: () => void;
  commitAdminChange: (
    updater: (prev: ClubDatabase) => ClubDatabase,
    description: string
  ) => Promise<boolean>;
  syncNow: () => Promise<void>;
  resolveConflictUseServer: () => void;
  resolveConflictOverwrite: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Bỏ qua nếu đầy bộ nhớ
  }
}

function toLocalPublic(data: ClubDatabase | PublicDatabase): PublicDatabase {
  if ('athletes' in data) {
    return {
      version: data.version,
      updatedAt: data.updatedAt,
      clubName: data.settings.clubName,
      tournaments: data.tournaments.map((t) => ({
        ...t,
        events: t.events.map((ev) => ({
          ...ev,
          entries: ev.entries.map((e) => ({
            id: e.id,
            displayName: e.displayName,
            seed: e.seed,
            groupId: e.groupId,
          })),
        })),
      })),
    };
  }
  return data;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const initialCached = readCache<ClubDatabase | PublicDatabase>(CACHE_DATA_KEY);
  const initialRole =
    (readCache<'admin' | 'viewer'>(CACHE_ROLE_KEY) as 'admin' | 'viewer') ||
    (getStoredToken() ? 'admin' : 'viewer');

  const [role, setRole] = useState<'admin' | 'viewer'>(initialRole);
  const [data, setData] = useState<ClubDatabase | PublicDatabase>(
    initialCached || createInitialDatabase()
  );
  const [etag, setEtag] = useState<string>(
    readCache<string>(CACHE_ETAG_KEY) || ''
  );
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pendingQueue, setPendingQueue] = useState<PendingMutation[]>(
    () => readCache<PendingMutation[]>(QUEUE_KEY) || []
  );
  const [conflict, setConflict] = useState<ConflictInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(!initialCached);
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  const dataRef = useRef(data);
  const etagRef = useRef(etag);
  const roleRef = useRef(role);
  const queueRef = useRef(pendingQueue);
  const syncingRef = useRef(false);

  dataRef.current = data;
  etagRef.current = etag;
  roleRef.current = role;
  queueRef.current = pendingQueue;

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      setToast({ message, type });
      window.setTimeout(() => {
        setToast((curr) => (curr?.message === message ? null : curr));
      }, 3500);
    },
    []
  );

  const persistState = useCallback(
    (nextData: ClubDatabase | PublicDatabase, nextRole: 'admin' | 'viewer', nextEtag: string) => {
      setData(nextData);
      setRole(nextRole);
      setEtag(nextEtag);
      writeCache(CACHE_DATA_KEY, nextData);
      writeCache(CACHE_ROLE_KEY, nextRole);
      writeCache(CACHE_ETAG_KEY, nextEtag);
    },
    []
  );

  const updateQueue = useCallback((nextQueue: PendingMutation[]) => {
    setPendingQueue(nextQueue);
    writeCache(QUEUE_KEY, nextQueue);
  }, []);

  const flushQueue = useCallback(async (): Promise<boolean> => {
    const queue = [...queueRef.current];
    if (queue.length === 0) return true;
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return false;
    }

    setSyncStatus('syncing');
    while (queue.length > 0) {
      const item = queue[0];
      const res = await saveRemoteState(
        item.nextData,
        item.baseVersion,
        etagRef.current
      );

      if (res.unauthorized) {
        setStoredToken(null);
        setRole('viewer');
        showToast('Phiên Ban tổ chức hết hạn, vui lòng đăng nhập lại', 'error');
        setSyncStatus('error');
        return false;
      }

      if (res.conflict && res.serverState) {
        setConflict({
          serverState: res.serverState,
          serverEtag: res.serverEtag || '',
          localAttempt: item.nextData,
          description: item.description,
        });
        setSyncStatus('conflict');
        return false;
      }

      if (!res.ok || !res.data) {
        setSyncStatus('error');
        return false;
      }

      queue.shift();
      updateQueue([...queue]);
      // Nếu còn item phía sau, cập nhật baseVersion theo bản mới vừa ghi
      if (queue.length > 0) {
        queue[0] = { ...queue[0], baseVersion: res.data.version };
      }
      persistState(res.data, 'admin', res.etag || '');
      setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
    }

    setSyncStatus('synced');
    showToast('Đã đồng bộ các thao tác chờ lên máy chủ', 'success');
    return true;
  }, [persistState, showToast, updateQueue]);

  const syncNow = useCallback(async () => {
    if (syncingRef.current) return;
    if (!navigator.onLine) {
      setIsOnline(false);
      setSyncStatus('offline');
      return;
    }
    syncingRef.current = true;
    try {
      // Ưu tiên đẩy hàng đợi offline trước
      if (queueRef.current.length > 0) {
        const flushed = await flushQueue();
        if (!flushed) return;
      }

      setSyncStatus('syncing');
      const localVer = dataRef.current.version;
      const verInfo = await fetchRemoteVersion();

      if (verInfo.version === localVer && lastSyncedAt) {
        // Không có phiên bản mới, chỉ kiểm tra nếu role đổi
        const hasToken = Boolean(getStoredToken());
        if ((hasToken && roleRef.current === 'admin') || (!hasToken && roleRef.current === 'viewer')) {
          setSyncStatus('synced');
          setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
          return;
        }
      }

      const res = await fetchRemoteState(
        lastSyncedAt ? localVer : undefined,
        roleRef.current
      );
      if (!res.unchanged && res.data) {
        persistState(res.data, res.role, res.etag);
      } else if (res.role !== roleRef.current) {
        const full = await fetchRemoteState(undefined, res.role);
        if (full.data) {
          persistState(full.data, full.role, full.etag);
        }
      }
      setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
      setSyncStatus('synced');
    } catch {
      setSyncStatus(navigator.onLine ? 'error' : 'offline');
    } finally {
      syncingRef.current = false;
      setLoading(false);
    }
  }, [flushQueue, lastSyncedAt, persistState]);

  // Khởi tạo và polling 7 giây + sự kiện focus/visibility/online
  useEffect(() => {
    (async () => {
      if (getStoredToken()) {
        const valid = await checkAuthValid();
        if (!valid) {
          setStoredToken(null);
          setRole('viewer');
        }
      }
      await syncNow();
    })();

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncNow();
      }
    }, 7000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncNow();
      }
    };
    const onOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const onOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [syncNow]);

  const loginAdmin = useCallback(
    async (pin: string) => {
      const res = await loginWithPin(pin);
      if (!res.ok) return res;
      const full = await fetchRemoteState();
      if (full.data) {
        persistState(full.data, full.role, full.etag);
      }
      setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
      setSyncStatus('synced');
      showToast('Đăng nhập Ban tổ chức thành công', 'success');
      return { ok: true };
    },
    [persistState, showToast]
  );

  const logoutAdmin = useCallback(async () => {
    setStoredToken(null);
    setRole('viewer');
    try {
      const pub = await fetchRemoteState();
      if (pub.data) {
        persistState(pub.data, 'viewer', pub.etag);
      }
    } catch {
      persistState(toLocalPublic(dataRef.current), 'viewer', '');
    }
    showToast('Đã chuyển sang chế độ Người xem', 'info');
  }, [persistState, showToast]);

  const commitAdminChange = useCallback(
    async (
      updater: (prev: ClubDatabase) => ClubDatabase,
      description: string
    ): Promise<boolean> => {
      if (roleRef.current !== 'admin' || !('athletes' in dataRef.current)) {
        showToast('Chỉ Ban tổ chức mới có quyền chỉnh sửa', 'error');
        return false;
      }

      const currentDb = dataRef.current;
      const nextDb = updater(currentDb);

      // Optimistic local update
      persistState(nextDb, 'admin', etagRef.current);

      if (!navigator.onLine) {
        const mutation: PendingMutation = {
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          baseVersion: currentDb.version,
          description,
          nextData: nextDb,
        };
        updateQueue([...queueRef.current, mutation]);
        setSyncStatus('offline');
        showToast('Đang mất mạng: đã lưu tạm để gửi lại sau', 'info');
        return true;
      }

      setSyncStatus('syncing');
      try {
        const res = await saveRemoteState(
          nextDb,
          currentDb.version,
          etagRef.current
        );

        if (res.unauthorized) {
          setStoredToken(null);
          setRole('viewer');
          setSyncStatus('error');
          showToast(res.error || 'Phiên đăng nhập hết hạn', 'error');
          return false;
        }

        if (res.conflict && res.serverState) {
          setConflict({
            serverState: res.serverState,
            serverEtag: res.serverEtag || '',
            localAttempt: nextDb,
            description,
          });
          setSyncStatus('conflict');
          return false;
        }

        if (!res.ok || !res.data) {
          setSyncStatus('error');
          showToast(res.error || 'Không thể lưu dữ liệu', 'error');
          return false;
        }

        persistState(res.data, 'admin', res.etag || '');
        setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
        setSyncStatus('synced');
        return true;
      } catch {
        const mutation: PendingMutation = {
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          baseVersion: currentDb.version,
          description,
          nextData: nextDb,
        };
        updateQueue([...queueRef.current, mutation]);
        setSyncStatus('offline');
        showToast('Mất kết nối: thao tác đã được xếp hàng chờ đồng bộ', 'info');
        return true;
      }
    },
    [persistState, showToast, updateQueue]
  );

  const resolveConflictUseServer = useCallback(() => {
    if (!conflict) return;
    persistState(conflict.serverState, 'admin', conflict.serverEtag);
    updateQueue([]);
    setConflict(null);
    setSyncStatus('synced');
    setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
    showToast('Đã tải bản dữ liệu mới nhất từ máy chủ', 'info');
  }, [conflict, persistState, showToast, updateQueue]);

  const resolveConflictOverwrite = useCallback(async () => {
    if (!conflict) return;
    setSyncStatus('syncing');
    const res = await saveRemoteState(
      conflict.localAttempt,
      conflict.serverState.version,
      conflict.serverEtag
    );
    if (res.ok && res.data) {
      persistState(res.data, 'admin', res.etag || '');
      updateQueue(queueRef.current.slice(1));
      setConflict(null);
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toLocaleTimeString('vi-VN'));
      showToast('Đã ghi đè thay đổi của bạn lên máy chủ', 'success');
    } else if (res.conflict && res.serverState) {
      setConflict({
        ...conflict,
        serverState: res.serverState,
        serverEtag: res.serverEtag || '',
      });
      setSyncStatus('conflict');
    } else {
      setSyncStatus('error');
      showToast(res.error || 'Không thể giải quyết xung đột', 'error');
    }
  }, [conflict, persistState, showToast, updateQueue]);

  const adminDb =
    role === 'admin' && 'athletes' in data ? (data as ClubDatabase) : null;
  const publicDb = toLocalPublic(data);

  return (
    <AppContext.Provider
      value={{
        role,
        isOnline,
        syncStatus,
        lastSyncedAt,
        pendingCount: pendingQueue.length,
        conflict,
        db: adminDb,
        publicDb,
        loading,
        toast,
        showToast,
        loginAdmin,
        logoutAdmin,
        commitAdminChange,
        syncNow,
        resolveConflictUseServer,
        resolveConflictOverwrite,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
