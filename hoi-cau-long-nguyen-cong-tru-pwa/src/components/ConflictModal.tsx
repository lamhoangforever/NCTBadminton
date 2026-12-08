import React from 'react';
import { AlertOctagon } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ConflictModal: React.FC = () => {
  const { conflict, resolveConflictUseServer, resolveConflictOverwrite } =
    useApp();

  if (!conflict) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="rounded-full bg-rose-100 p-2.5 text-rose-600">
            <AlertOctagon className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Phát hiện xung đột dữ liệu
            </h3>
            <p className="text-xs text-slate-500">
              Phiên bản máy chủ: v{conflict.serverState.version}
            </p>
          </div>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Ban tổ chức khác vừa lưu thay đổi mới lên máy chủ trong lúc bạn đang
          thao tác (<strong>{conflict.description}</strong>). Hệ thống không tự
          ý ghi đè để tránh mất dữ liệu.
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            onClick={resolveConflictUseServer}
            className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white active:bg-emerald-700"
          >
            Tải bản mới từ máy chủ (Khuyên dùng)
          </button>
          <button
            onClick={() => void resolveConflictOverwrite()}
            className="w-full rounded-xl border border-rose-300 bg-rose-50 py-3 text-sm font-semibold text-rose-700 active:bg-rose-100"
          >
            Ghi đè bản của tôi lên máy chủ
          </button>
        </div>
      </div>
    </div>
  );
};
