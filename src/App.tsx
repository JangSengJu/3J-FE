import { useCallback, useEffect, useRef, useState } from 'react'
import AuthPage from './pages/AuthPage'
import ResourceDashboard from './pages/ResourceDashboard'
import RecommendPage from './pages/RecommendPage'
import Nav, { type Tab } from './pages/Nav'
import { emptyBudget, type Budget } from './data/catalog'
import { restoreSession, signOut } from './api/auth'
import { fetchBudget, saveBudget } from './api/budget'
import { ApiError, setUnauthorizedHandler } from './api/client'

// 저장 재시도 간격은 2초부터 두 배씩 늘리고 최대 30초
const RETRY_BASE_MS = 2000
const RETRY_MAX_MS = 30_000

// 네트워크 오류, 서버 오류, 시간 초과, 요청 제한만 다시 시도
const isRetryable = (e: unknown) =>
  !(e instanceof ApiError) || e.status >= 500 || e.status === 408 || e.status === 429

// 최상위 컴포넌트로 로그인 상태와 탭, 예산 데이터를 관리
function App() {
  const [userId, setUserId] = useState<string | null>(null)
  const [booting, setBooting] = useState(true)
  const [tab, setTab] = useState<Tab>('dashboard')
  const [budget, setBudget] = useState<Budget>(emptyBudget)
  const [saveError, setSaveError] = useState<'retrying' | 'failed' | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reloading, setReloading] = useState(false)
  // 서버에서 예산을 불러온 뒤에만 저장해, 빈 상태로 덮어쓰는 일을 막는다
  const loaded = useRef(false)
  // 저장 요청이 순서대로 서버에 도착하도록 앞선 저장이 끝난 뒤 다음 저장을 실행
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  // 로그아웃하면 값을 올려, 그 전에 시작한 예산 조회 결과를 무시
  const session = useRef(0)

  // 로그인할 때 예산을 불러온 뒤 사용자 설정
  const enter = useCallback(async (id: string) => {
    const current = session.current
    loaded.current = false
    try {
      const next = await fetchBudget()
      if (current !== session.current) return
      setBudget(next)
      setLoadError(false)
      loaded.current = true
    } catch {
      if (current !== session.current) return
      setBudget(emptyBudget())
      setLoadError(true)
    }
    setUserId(id)
  }, [])

  // 예산 조회에 실패했을 때 다시 불러오기
  const reload = async (id: string) => {
    setReloading(true)
    await enter(id)
    setReloading(false)
  }

  // 로그아웃할 때 화면 상태 초기화
  const leave = useCallback(() => {
    session.current += 1
    loaded.current = false
    setSaveError(null)
    setLoadError(false)
    setReloading(false)
    setUserId(null)
    setBudget(emptyBudget())
    setTab('dashboard')
  }, [])

  // 앱 시작 시 401 핸들러 등록 및 세션 복구
  useEffect(() => {
    setUnauthorizedHandler(leave)
    restoreSession()
      .then((user) => (user ? enter(user.id) : undefined))
      .finally(() => setBooting(false))
    return () => setUnauthorizedHandler(null)
  }, [enter, leave])

  // 변경 후 400ms 동안 추가 입력이 없으면 자동 저장하고, 실패하면 간격을 늘려 다시 시도
  useEffect(() => {
    if (!userId || !loaded.current) return
    // 예산이 다시 바뀌거나 로그아웃하면 이전 값의 저장과 재시도를 중단
    let cancelled = false
    let timer: number
    const save = (retry: number) => {
      saveQueue.current = saveQueue.current.then(async () => {
        if (cancelled) return
        try {
          await saveBudget(budget)
          if (!cancelled) setSaveError(null)
        } catch (e) {
          if (cancelled) return
          if (!isRetryable(e)) return setSaveError('failed')
          setSaveError('retrying')
          timer = window.setTimeout(() => save(retry + 1), Math.min(RETRY_BASE_MS * 2 ** retry, RETRY_MAX_MS))
        }
      })
    }
    timer = window.setTimeout(() => save(0), 400)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [userId, budget])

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
        <div className="d-alert" role="alert">
          <b>저장 실패</b>
          <span>
            변경 사항을 서버에 저장하지 못했어요.{' '}
            {saveError === 'retrying' ? '잠시 후 자동으로 다시 시도해요.' : '내용을 수정하면 다시 저장해요.'}
          </span>
        </div>
      )}
      {loadError ? (
        // 빈 화면에서 입력한 내용이 사라지지 않도록 불러오기 전에는 편집 화면을 숨김
        <div className="d-wrap">
          <div className="d-alert" role="alert">
            <b>불러오기 실패</b>
            <span>저장된 예산을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</span>
            <button type="button" className="d-pill solid" disabled={reloading} onClick={() => reload(userId)}>
              {reloading ? '불러오는 중…' : '다시 불러오기'}
            </button>
          </div>
        </div>
      ) : (
        <>
          {tab === 'dashboard' && (
            <ResourceDashboard
              userId={userId}
              budget={budget}
              onChange={(patch) => setBudget((b) => ({ ...b, ...patch }))}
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
