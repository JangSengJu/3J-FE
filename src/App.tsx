import { useCallback, useEffect, useState } from 'react'
import AuthPage from './pages/AuthPage'
import ResourceDashboard from './pages/ResourceDashboard'
import RecommendPage from './pages/RecommendPage'
import Nav, { type Tab } from './pages/Nav'
import { restoreSession, signOut } from './api/auth'
import { setUnauthorizedHandler } from './api/client'
import { useBudget } from './hooks/useBudget'
import Alert from './components/Alert'

// 최상위 컴포넌트로 로그인 상태와 탭을 관리
function App() {
  const [userId, setUserId] = useState<string | null>(null)
  const [booting, setBooting] = useState(true)
  const [tab, setTab] = useState<Tab>('dashboard')
  const { budget, update, load, reload, reset, loadError, reloading, saveError } = useBudget(userId)

  // 로그인할 때 예산을 불러온 뒤 사용자 설정
  const enter = useCallback(async (id: string) => {
    if (await load()) setUserId(id)
  }, [load])

  // 로그아웃할 때 화면 상태 초기화
  const leave = useCallback(() => {
    reset()
    setUserId(null)
    setTab('dashboard')
  }, [reset])

  // 앱 시작 시 401 핸들러 등록 및 세션 복구
  useEffect(() => {
    setUnauthorizedHandler(leave)
    restoreSession()
      .then((user) => (user ? enter(user.id) : undefined))
      .finally(() => setBooting(false))
    return () => setUnauthorizedHandler(null)
  }, [enter, leave])

  // 서버 로그아웃이 실패해도 화면은 로그아웃
  const logout = async () => {
    await signOut().catch(() => undefined)
    leave()
  }

  // 세션 확인 중에는 빈 화면, 비로그인 시 인증 화면
  if (booting) return null
  if (!userId) return <AuthPage onAuth={enter} />

  return (
    <div className="c-page dash">
      <Nav tab={tab} onTab={setTab} userId={userId} onLogout={logout} />
      {saveError && (
        <Alert title="저장 실패">
          변경 사항을 서버에 저장하지 못했어요.{' '}
          {saveError === 'retrying' ? '잠시 후 자동으로 다시 시도해요.' : '내용을 수정하면 다시 저장해요.'}
        </Alert>
      )}
      {loadError ? (
        // 빈 화면에서 입력한 내용이 사라지지 않도록 불러오기 전에는 편집 화면을 숨김
        <div className="d-wrap">
          <Alert
            title="불러오기 실패"
            action={
              <button type="button" className="d-pill solid" disabled={reloading} onClick={reload}>
                {reloading ? '불러오는 중…' : '다시 불러오기'}
              </button>
            }
          >
            저장된 예산을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.
          </Alert>
        </div>
      ) : (
        <>
          {tab === 'dashboard' && (
            <ResourceDashboard
              userId={userId}
              budget={budget}
              onChange={update}
              onAnalyze={() => setTab('recommend')}
            />
          )}
          {/* 탭을 옮겨도 분석 결과와 진행 중인 요청이 유지되도록 숨김 처리 */}
          <div hidden={tab !== 'recommend'}>
            <RecommendPage budget={budget} />
          </div>
        </>
      )}
    </div>
  )
}

export default App
