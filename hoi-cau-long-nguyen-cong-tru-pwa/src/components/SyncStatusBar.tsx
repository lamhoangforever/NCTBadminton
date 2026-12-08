import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  LogOut,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface SyncStatusBarProps {
  onOpenLogin: () => void;
}

export const SyncStatusBar: React.FC<SyncStatusBarProps> = ({ onOpenLogin }) => {
  const {
    role,
    syncStatus,
    lastSyncedAt,
    pendingCount,
    publicDb,
    syncNow,
    logoutAdmin,
  } = useApp();

  const renderBadge = () => {
    if (syncStatus === 'offline') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
          <WifiOff className="h-3 w-3" />
          Ngoại tuyến{pendingCount > 0 ? ` (${pendingCount} chờ)` : ''}
        </span>
      );
    }
    if (syncStatus === 'conflict') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-800">
          <AlertCircle className="h-3 w-3" />
          Xung đột
        </span>
      );
    }
    if (syncStatus === 'syncing') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
          <RefreshCw className="h-3 w-3 animate-spin" />
          Đang đồng bộ
        </span>
      );
    }
    if (syncStatus === 'error') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-800">
          <AlertCircle className="h-3 w-3" />
          Lỗi đồng bộ
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-900/30 px-2 py-0.5 text-[11px] font-medium text-emerald-50">
        <CheckCircle2 className="h-3 w-3" />
        {lastSyncedAt ? `Cập nhật ${lastSyncedAt}` : 'Đã đồng bộ'}
      </span>
    );
  };

  return (
    <header className="sticky top-0 z-30 bg-emerald-700 text-white shadow-md">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-3.5 py-2.5">
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold tracking-tight">
            {publicDb.clubName || 'Hội cầu lông Nguyễn Công Trứ'}
          </h1>
          <div className="mt-0.5 flex items-center gap-2">
            {renderBadge()}
            <span className="text-[11px] text-emerald-100">
              {role === 'admin' ? '• Ban tổ chức' : '• Người xem'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => void syncNow()}
            className="rounded-xl bg-emerald-800/60 p-2 text-emerald-50 active:bg-emerald-900"
            title="Kiểm tra đồng bộ ngay"
            aria-label="Đồng bộ"
          >
            <RefreshCw
              className={`h-4 w-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
            />
          </button>

          {role === 'admin' ? (
            <button
              onClick={logoutAdmin}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-800/80 px-2.5 py-1.5 text-xs font-semibold text-white active:bg-emerald-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              Thoát BTC
            </button>
          ) : (
            <button
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-xs font-bold text-emerald-800 shadow-sm active:bg-emerald-50"
            >
              <Lock className="h-3.5 w-3.5" />
              BTC
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
