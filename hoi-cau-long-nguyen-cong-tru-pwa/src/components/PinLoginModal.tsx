import React, { useState } from 'react';
import { Lock, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface PinLoginModalProps {
  open: boolean;
  onClose: () => void;
}

export const PinLoginModal: React.FC<PinLoginModalProps> = ({ open, onClose }) => {
  const { loginAdmin } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) {
      setError('Vui lòng nhập mã PIN');
      return;
    }
    setSubmitting(true);
    setError('');
    const res = await loginAdmin(pin.trim());
    setSubmitting(false);
    if (res.ok) {
      setPin('');
      onClose();
    } else {
      setError(res.error || 'Mã PIN không đúng');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="rounded-full bg-emerald-100 p-2 text-emerald-700">
              <Lock className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Đăng nhập Ban tổ chức
            </h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Mã PIN quản trị
            </label>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Nhập mã PIN..."
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base tracking-widest focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm active:bg-emerald-700 disabled:opacity-60"
          >
            {submitting ? 'Đang kiểm tra...' : 'Xác nhận đăng nhập'}
          </button>
        </form>
      </div>
    </div>
  );
};
