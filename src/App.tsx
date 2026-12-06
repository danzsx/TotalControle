import React, { Suspense, lazy, useEffect } from 'react';
import { AppProvider, useApp } from './application/AppContext';
import type { NavTab } from './domain/types';
import { Sidebar } from './ui/components/Sidebar';
import { ToastContainer } from './ui/components/ToastContainer';
import { CycleView } from './ui/views/CycleView';
import { DashboardView } from './ui/views/DashboardView';
import { ErrorsView } from './ui/views/ErrorsView';
import { TrailsView } from './ui/views/TrailsView';

const CardsView = lazy(() =>
  import('./ui/views/CardsView').then((m) => ({ default: m.CardsView })),
);
const HistoryView = lazy(() =>
  import('./ui/views/HistoryView').then((m) => ({ default: m.HistoryView })),
);
const SettingsView = lazy(() =>
  import('./ui/views/SettingsView').then((m) => ({ default: m.SettingsView })),
);
const StatsView = lazy(() =>
  import('./ui/views/StatsView').then((m) => ({ default: m.StatsView })),
);

const ViewFallback: React.FC = () => (
  <div className="min-h-[40vh] flex items-center justify-center">
    <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/90 border border-[#EAE9E4] text-xs text-[#6B7280] shadow-xs">
      <span className="w-2 h-2 rounded-full iridescent-orb animate-pulse" />
      Carregando módulo...
    </div>
  </div>
);

const Shell: React.FC = () => {
  const {
    ready,
    loadError,
    persistenceError,
    retryPersist,
    revealDataFolder,
    isDesktop,
    activeTab,
    setActiveTab,
    cardsEnabled,
  } = useApp();

  // Atalhos globais de navegação: Ctrl+1..7 (quando fora de campos de texto)
  useEffect(() => {
    if (!ready) return;
    const tabOrder: NavTab[] = cardsEnabled
      ? ['dashboard', 'trails', 'cycle', 'errors', 'cards', 'stats', 'history']
      : ['dashboard', 'trails', 'cycle', 'errors', 'stats', 'history'];

    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const digit = Number(e.key);
      if (Number.isInteger(digit) && digit >= 1 && digit <= tabOrder.length) {
        e.preventDefault();
        setActiveTab(tabOrder[digit - 1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ready, cardsEnabled, setActiveTab]);

  if (loadError) {
    return (
      <div className="h-screen w-screen canvas-dots flex items-center justify-center p-6">
        <div className="max-w-md rounded-3xl bg-white border border-[#FECACA] p-6 text-center space-y-4 shadow-sm">
          <div className="space-y-1.5">
            <h1 className="font-display text-lg font-semibold text-[#B91C1C]">
              Erro ao inicializar banco de dados
            </h1>
            <p className="text-sm text-[#6B7280] break-words">{loadError}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-[#111827] hover:bg-[#1F2937] text-white text-sm font-medium transition cursor-pointer"
            >
              Tentar novamente
            </button>
            {isDesktop && (
              <button
                type="button"
                onClick={() => void revealDataFolder()}
                className="px-4 py-2 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111827] text-sm font-medium transition cursor-pointer"
              >
                Abrir pasta de dados
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="h-screen w-screen canvas-dots flex items-center justify-center">
        <div className="flex items-center gap-3 px-4 py-2.5 rounded-full bg-white/90 border border-[#EAE9E4] shadow-[0_4px_20px_rgba(17,24,39,0.04)] text-sm text-[#6B7280]">
          <span className="w-2.5 h-2.5 rounded-full iridescent-orb animate-pulse" />
          Carregando espaço de aprendizagem...
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen canvas-dots flex gap-5 p-4 md:p-5 overflow-hidden">
      <Sidebar />
      <main className="flex-1 h-full overflow-y-auto pr-1 pb-6">
        {persistenceError && (
          <div
            role="alert"
            className="mb-4 max-w-[1280px] mx-auto rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#991B1B]"
          >
            <span>
              <strong>Falha ao salvar em disco:</strong> {persistenceError}. Suas alterações recentes estão apenas em memória.
            </span>
            <button
              type="button"
              onClick={() => void retryPersist()}
              className="px-3 py-1.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold transition cursor-pointer shrink-0"
            >
              Tentar salvar novamente
            </button>
          </div>
        )}
        <Suspense fallback={<ViewFallback />}>
          {activeTab === 'dashboard' && <DashboardView />}
          {activeTab === 'trails' && <TrailsView />}
          {activeTab === 'cycle' && <CycleView />}
          {activeTab === 'errors' && <ErrorsView />}
          {activeTab === 'cards' && cardsEnabled && <CardsView />}
          {activeTab === 'stats' && <StatsView />}
          {activeTab === 'history' && <HistoryView />}
          {activeTab === 'settings' && <SettingsView />}
        </Suspense>
      </main>
      <ToastContainer />
    </div>
  );
};

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="h-screen w-screen canvas-dots flex items-center justify-center p-6">
          <div className="max-w-md rounded-3xl bg-white border border-[#FECACA] p-6 text-center space-y-3 shadow-sm">
            <h1 className="font-display text-lg font-semibold text-[#B91C1C]">
              Ocorreu um erro inesperado na interface
            </h1>
            <p className="text-sm text-[#6B7280] break-words">
              {this.state.error.message || 'Erro de renderização.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-[#111827] hover:bg-[#1F2937] text-white text-sm font-medium transition cursor-pointer"
            >
              Recarregar aplicativo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <AppErrorBoundary>
      <AppProvider>
        <Shell />
      </AppProvider>
    </AppErrorBoundary>
  );
}

export default App;

