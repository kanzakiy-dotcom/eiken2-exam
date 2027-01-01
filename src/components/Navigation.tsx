import { BarChart3, BookOpen, CheckSquare, Home } from 'lucide-react';
import type { TabId } from '../types/eiken';

interface NavigationProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

const NAV_ITEMS: { id: TabId; label: string; Icon: typeof Home }[] = [
  { id: 'home', label: 'ホーム', Icon: Home },
  { id: 'quiz', label: 'テスト', Icon: CheckSquare },
  { id: 'cards', label: '単語帳', Icon: BookOpen },
  { id: 'progress', label: '記録', Icon: BarChart3 },
];

/** スマホは下部タブバー、PCは左サイドバーに自動切替するナビゲーション */
export function Navigation({ activeTab, onSelectTab }: NavigationProps) {
  return (
    <nav className="nav-bar" aria-label="メインナビゲーション">
      <div className="nav-brand">
        <div className="nav-brand-badge" aria-hidden="true">
          2
        </div>
        <div className="nav-brand-title">英検2級 単熟語</div>
      </div>
      <div className="nav-list">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              className="nav-item"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(id)}
            >
              <Icon size={22} strokeWidth={isActive ? 2.3 : 1.9} aria-hidden="true" />
              <span className="nav-item-label">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
