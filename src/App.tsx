import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  FileText,
  IndianRupee,
  FlaskConical,
  Table2,
  ShieldCheck,
  TrendingUp,
  MessageSquare,
  Download,
  Menu,
  X,
} from 'lucide-react';
import type { AnalyticsPayload, DashboardFilters } from './types';
import { OverviewView } from './components/OverviewView';
import { CfoMemoView } from './components/CfoMemoView';
import { UnitEconomicsView } from './components/UnitEconomicsView';
import { ExperimentView } from './components/ExperimentView';
import { QuestionsView } from './components/QuestionsView';
import { DataQualityView } from './components/DataQualityView';
import { BonusView } from './components/BonusView';
import { AskDataView } from './components/AskDataView';

type TabId =
  | 'overview'
  | 'memo'
  | 'economics'
  | 'experiment'
  | 'questions'
  | 'quality'
  | 'bonus'
  | 'chat';

const NAV_ITEMS: Array<{ id: TabId; label: string; group: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', group: 'Analysis', icon: LayoutDashboard },
  { id: 'memo', label: 'CFO Memo', group: 'Analysis', icon: FileText },
  { id: 'economics', label: 'Unit Economics', group: 'Deep Dives', icon: IndianRupee },
  { id: 'experiment', label: 'Experiment', group: 'Deep Dives', icon: FlaskConical },
  { id: 'questions', label: '12 Questions', group: 'Verification', icon: Table2 },
  { id: 'quality', label: 'Data Quality', group: 'Verification', icon: ShieldCheck },
  { id: 'bonus', label: 'Forecast & Guide', group: 'Bonus', icon: TrendingUp },
  { id: 'chat', label: 'Ask the Data', group: 'Bonus', icon: MessageSquare },
];

export default function App() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [filters, setFilters] = useState<DashboardFilters>({
    city: 'ALL',
    hourBand: 'ALL',
    weekFilter: 'since_launch',
    expGroup: 'ALL',
    includeNov23: false,
  });

  useEffect(() => {
    let active = true;
    fetch('/api/analytics')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: AnalyticsPayload) => {
        if (active) {
          setData(json);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load analytics data');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const handleSelectTab = (id: string) => {
    setActiveTab(id as TabId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Zippto Night Owl
          </span>
        </div>
        <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {['Analysis', 'Deep Dives', 'Verification', 'Bonus'].map((grp) => (
            <div key={grp}>
              <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400">
                {grp}
              </div>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((i) => i.group === grp).map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelectTab(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="p-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-1">
          <div className="font-medium text-slate-700">Dataset v1.1</div>
          <div>340,249 raw · 316,981 delivered</div>
          <div>Aug 3 – Nov 22, 2026 (IST)</div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-white border-r border-slate-200 flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold tracking-tight text-slate-900">
                Zippto Night Owl
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-slate-600 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-md ${
                      active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                {currentNav.group}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 whitespace-nowrap">
                {currentNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/api/export/sql"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export SQL
            </a>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          {loading && (
            <div className="space-y-4">
              <div className="h-28 bg-white border border-slate-200 rounded-lg animate-pulse" />
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
                ))}
              </div>
              <div className="h-80 bg-white border border-slate-200 rounded-lg animate-pulse" />
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-sm text-red-800">
              <div className="font-semibold mb-1">Could not load Zippto analytics dataset</div>
              <p>{error}</p>
            </div>
          )}

          {!loading && !error && data && (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  data={data}
                  filters={filters}
                  onChangeFilters={setFilters}
                  onNavigate={handleSelectTab}
                />
              )}
              {activeTab === 'memo' && <CfoMemoView data={data} />}
              {activeTab === 'economics' && <UnitEconomicsView data={data} />}
              {activeTab === 'experiment' && <ExperimentView data={data} />}
              {activeTab === 'questions' && <QuestionsView data={data} />}
              {activeTab === 'quality' && <DataQualityView data={data} />}
              {activeTab === 'bonus' && <BonusView data={data} />}
              {activeTab === 'chat' && <AskDataView />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
