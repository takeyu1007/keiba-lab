import {
  BarChart3,
  Compass,
  GitCompareArrows,
  Settings,
} from 'lucide-react';
import type { ActiveTab } from '../types/keiba';

interface BottomNavProps {
  activeTab: ActiveTab;
  compareCount: number;
  onSelect: (tab: ActiveTab) => void;
}

export function BottomNav({
  activeTab,
  compareCount,
  onSelect,
}: BottomNavProps) {
  return (
    <nav
      aria-label="メインナビゲーション"
      className="fixed right-0 bottom-0 left-0 z-40 mx-auto max-w-[440px] border-t border-slate-200 bg-white/95 backdrop-blur-md safe-bottom dark:border-slate-800/90 dark:bg-slate-950/95"
    >
      <div className="grid grid-cols-4">
        <NavButton
          active={activeTab === 'analyze'}
          label="分析・検索"
          onClick={() => onSelect('analyze')}
          icon={<BarChart3 className="h-5 w-5" />}
        />

        <NavButton
          active={activeTab === 'compare'}
          label="比較・AI"
          badge={compareCount > 0 ? compareCount : undefined}
          onClick={() => onSelect('compare')}
          icon={<GitCompareArrows className="h-5 w-5" />}
        />

        <NavButton
          active={activeTab === 'links'}
          label="リンク"
          onClick={() => onSelect('links')}
          icon={<Compass className="h-5 w-5" />}
        />

        <NavButton
          active={activeTab === 'settings'}
          label="設定・DB"
          onClick={() => onSelect('settings')}
          icon={<Settings className="h-5 w-5" />}
        />
      </div>
    </nav>
  );
}

function NavButton({
  active,
  label,
  icon,
  badge,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`relative flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 py-2 transition ${
        active
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
      }`}
    >
      {active && (
        <span className="absolute top-0 left-1/2 h-0.5 w-9 -translate-x-1/2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
      )}
      <span className="relative">
        {icon}
        {badge !== undefined && (
          <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-extrabold text-white tabular-nums dark:bg-emerald-500 dark:text-slate-950">
            {badge}
          </span>
        )}
      </span>
      <span className="text-[10.5px] font-semibold leading-none">{label}</span>
    </button>
  );
}
