export type Tab = 'dashboard' | 'recommend'

interface Props {
  tab: Tab
  onTab: (tab: Tab) => void
  userId: string
  onLogout: () => void
}

// 상단 탭 메뉴와 로그아웃 버튼
export default function Nav({ tab, onTab, userId, onLogout }: Props) {
  return (
    <nav className="c-nav">
      <div className="c-tabs">
        <button type="button" className={`c-tab${tab === 'dashboard' ? ' on' : ''}`} onClick={() => onTab('dashboard')}>
          Dashboard
        </button>
        <button type="button" className={`c-tab${tab === 'recommend' ? ' on' : ''}`} onClick={() => onTab('recommend')}>
          Savings
        </button>
      </div>
      <div className="c-user">
        <span>{userId}</span>
        <button type="button" className="c-btn" onClick={onLogout}>
          로그아웃
        </button>
      </div>
    </nav>
  )
}