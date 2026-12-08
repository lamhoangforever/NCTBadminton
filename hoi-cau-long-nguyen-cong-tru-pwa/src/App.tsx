import React, { useState } from 'react';
import {
  Award,
  CalendarDays,
  Settings,
  Trophy,
  Users,
} from 'lucide-react';
import { AthletesTab } from './components/AthletesTab';
import { ConflictModal } from './components/ConflictModal';
import { PinLoginModal } from './components/PinLoginModal';
import { ScheduleTab } from './components/ScheduleTab';
import { SettingsTab } from './components/SettingsTab';
import { StandingsTab } from './components/StandingsTab';
import { SyncStatusBar } from './components/SyncStatusBar';
import { TournamentsTab } from './components/TournamentsTab';
import { AppProvider, useApp } from './context/AppContext';

type TabKey = 'tournaments' | 'schedule' | 'standings' | 'athletes' | 'settings';

const MainShell: React.FC = () => {
  const { role, publicDb, loading, toast } = useApp();
  const [activeTab, setActiveTab] = useState<TabKey>('tournaments');
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('');
  const [loginOpen, setLoginOpen] = useState(false);

  const activeTournament =
    publicDb.tournaments.find((t) => t.id === selectedTournamentId) ||
    publicDb.tournaments[0] ||
    null;

  // Nếu người dùng thoát BTC khi đang ở tab chỉ dành cho BTC, chuyển về tab Giải đấu
  const effectiveTab: TabKey =
    role !== 'admin' && (activeTab === 'athletes' || activeTab === 'settings')
      ? 'tournaments'
      : activeTab;

  const tabs: { key: TabKey; label: string; icon: React.ReactNode; adminOnly?: boolean }[] = [
    { key: 'tournaments', label: 'Giải đấu', icon: <Trophy className="h-5 w-5" /> },
    { key: 'schedule', label: 'Lịch đấu', icon: <CalendarDays className="h-5 w-5" /> },
    { key: 'standings', label: 'Xếp hạng', icon: <Award className="h-5 w-5" /> },
    {
      key: 'athletes',
      label: 'VĐV',
      icon: <Users className="h-5 w-5" />,
      adminOnly: true,
    },
    {
      key: 'settings',
      label: 'Cài đặt',
      icon: <Settings className="h-5 w-5" />,
      adminOnly: true,
    },
  ];

  const visibleTabs = tabs.filter((t) => !t.adminOnly || role === 'admin');

  return (
    <div className="min-h-screen bg-slate-100">
      <SyncStatusBar onOpenLogin={() => setLoginOpen(true)} />

      <main className="mx-auto max-w-3xl px-3 pt-3">
        {loading ? (
          <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
            Đang tải dữ liệu giải đấu...
          </div>
        ) : (
          <>
            {effectiveTab === 'tournaments' && (
              <TournamentsTab
                selectedTournamentId={activeTournament?.id || ''}
                onSelectTournament={setSelectedTournamentId}
                onGoToSchedule={() => setActiveTab('schedule')}
              />
            )}
            {effectiveTab === 'schedule' && (
              <ScheduleTab tournament={activeTournament} />
            )}
            {effectiveTab === 'standings' && (
              <StandingsTab tournament={activeTournament} />
            )}
            {effectiveTab === 'athletes' && role === 'admin' && <AthletesTab />}
            {effectiveTab === 'settings' && role === 'admin' && <SettingsTab />}
          </>
        )}
      </main>

      {/* Bottom Navigation Bar ưu tiên điện thoại */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-around">
          {visibleTabs.map((t) => {
            const isActive = effectiveTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition ${
                  isActive ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast thông báo */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 w-[90%] max-w-sm -translate-x-1/2">
          <div
            className={`rounded-2xl px-4 py-2.5 text-center text-xs font-semibold text-white shadow-lg ${
              toast.type === 'error'
                ? 'bg-rose-600'
                : toast.type === 'success'
                  ? 'bg-emerald-700'
                  : 'bg-slate-800'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}

      <PinLoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
      <ConflictModal />
    </div>
  );
};

export const App: React.FC = () => (
  <AppProvider>
    <MainShell />
  </AppProvider>
);

export default App;
