import { useCallback, useEffect, useState } from 'react'
import AuthPage from './pages/AuthPage'
import ResourceDashboard from './pages/ResourceDashboard'
import RecommendPage from './pages/RecommendPage'
import Nav, { type Tab } from './pages/Nav'
import { fetchMe, prepareSession, signOut } from './api/auth'
import { checkAccount, setAccountChangeHandler, setUnauthorizedHandler } from './api/client'
import { useBudget } from './hooks/useBudget'
import Alert from './components/Alert'
import LogoutErrorModal from './components/LogoutErrorModal'
import Loading from './components/Loading'

// 새로고침해도 보던 탭이 유지되도록 URL 해시에 기록
const SAVINGS_HASH = '#savings'
const tabFromUrl = (): Tab => (window.location.hash === SAVINGS_HASH ? 'recommend' : 'dashboard')

// 최상위 컴포넌트로 로그인 상태와 탭을 관리
function App() {
  const [userId, setUserId] = useState<string | null>(null)
  const [booting, setBooting] = useState(true)
  const [bootError, setBootError] = useState(false)
  const [tab, setTab] = useState<Tab>(tabFromUrl)
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState<'save' | 'signout' | null>(null)
  const { budget, update, load, reload, reset, flush, loadError, reloading, saveError } = useBudget(userId)

  // 탭이 바뀌면 방문 기록을 쌓지 않고 URL만 갱신
  useEffect(() => {
    const { pathname, search } = window.location
    window.history.replaceState(null, '', `${pathname}${search}${tab === 'recommend' ? SAVINGS_HASH : ''}`)
  }, [tab])

  // 로그인할 때 예산을 불러온 뒤 사용자 설정
  const enter = useCallback(async (id: string) => {
    if (await load()) setUserId(id)
  }, [load])

  // 로그아웃할 때 화면 상태 초기화
  const leave = useCallback(() => {
    reset()
    setUserId(null)
    setTab('dashboard')
    setLogoutError(null)
  }, [reset])

  // 다른 탭에서 로그인 상태가 바뀌면 이전 계정의 화면을 버리고 다시 불러옴
  useEffect(() => {
    setAccountChangeHandler(() => {
      // 이전 계정의 변경은 저장할 수 없으므로 초기화해 이탈 경고를 띄우지 않음
      reset()
      window.location.reload()
    })
    window.addEventListener('storage', checkAccount)
    return () => {
      window.removeEventListener('storage', checkAccount)
      setAccountChangeHandler(null)
    }
  }, [reset])

  // 앱 시작 시 401 핸들러 등록 및 세션 복구
  useEffect(() => {
    setUnauthorizedHandler(leave)
    // 개발 모드에서 effect가 다시 실행되면 이전 실행은 중단해 중복 요청을 막음
    let active = true
    const restore = async () => {
      if (!(await prepareSession()) || !active) return
      // 대기 시간을 줄이려고 사용자와 예산을 동시에 조회
      const [user, loadedBudget] = await Promise.all([fetchMe(), load()])
      if (!active) return
      if (!user) leave()
      else if (loadedBudget) setUserId(user.id)
    }
    restore()
      // 장애로 세션을 확인하지 못하면 로그인 화면 대신 오류 안내
      .catch(() => { if (active) setBootError(true) })
      .finally(() => { if (active) setBooting(false) })
    return () => {
      active = false
      setUnauthorizedHandler(null)
    }
  }, [load, leave])

  // 남은 변경을 저장한 뒤 서버 로그아웃에 성공하면 화면을 로그아웃하고 실패하면 모달 표시
  const logout = async (discard = false) => {
    setLoggingOut(true)
    setLogoutError(null)
    try {
      if (!discard) {
        const result = await flush()
        // 저장 중 세션이 만료되면 이미 로그아웃 처리됨
        if (result === 'expired') return
        if (result === 'failed') return setLogoutError('save')
      }
      await signOut()
      leave()
    } catch {
      setLogoutError('signout')
    } finally {
      setLoggingOut(false)
    }
  }

  // 세션 확인 중에는 로딩 화면, 비로그인 시 인증 화면
  if (booting) return <Loading />
  if (bootError) {
    return (
      <div className="c-page dash">
        <div className="d-wrap">
          <Alert
            title="연결 실패"
            action={
              <button type="button" className="d-pill solid" onClick={() => window.location.reload()}>
                다시 시도
              </button>
            }
          >
            로그인 상태를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.
          </Alert>
        </div>
      </div>
    )
  }
  if (!userId) return <AuthPage onAuth={enter} />

  return (
    // 로그아웃 중에 수정한 내용이 사라지지 않도록 입력을 막음
    <div className="c-page dash" inert={loggingOut}>
      <Nav tab={tab} onTab={setTab} userId={userId} onLogout={() => logout()} loggingOut={loggingOut} />
      {logoutError && (
        <LogoutErrorModal
          unsaved={logoutError === 'save'}
          onRetry={() => logout()}
          onDiscard={() => logout(true)}
          onClose={() => setLogoutError(null)}
        />
      )}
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
