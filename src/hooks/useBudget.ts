import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchBudget, saveBudget } from '../api/budget'
import { ApiError } from '../api/client'
import { emptyBudget, type Budget } from '../data/catalog'

const SAVE_DELAY_MS = 400
// 저장 재시도 간격은 2초부터 두 배씩 늘리고 최대 30초
const RETRY_BASE_MS = 2000
const RETRY_MAX_MS = 30_000

// 네트워크 오류, 서버 오류, 시간 초과, 요청 제한만 다시 시도
const isRetryable = (e: unknown) =>
  !(e instanceof ApiError) || e.status >= 500 || e.status === 408 || e.status === 429

// 예산의 조회, 수정, 자동 저장을 관리
export function useBudget(userId: string | null) {
  const [budget, setBudget] = useState<Budget>(emptyBudget)
  const [loadError, setLoadError] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [saveError, setSaveError] = useState<'retrying' | 'failed' | null>(null)
  // 서버에서 예산을 불러온 뒤에만 저장해, 빈 상태로 덮어쓰는 일을 막는다
  const loaded = useRef(false)
  // 초기화하면 값을 올려, 그 전에 시작한 예산 조회 결과를 무시
  const session = useRef(0)
  // 저장 요청이 순서대로 서버에 도착하도록 앞선 저장이 끝난 뒤 다음 저장을 실행
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  // 화면의 최신 예산과 서버에 반영된 예산으로, 둘이 다르면 저장하지 않은 변경이 있음
  const latest = useRef(budget)
  const saved = useRef<Budget | null>(null)
  const hasUnsaved = useCallback(() => loaded.current && latest.current !== saved.current, [])

  // 예산을 불러오며, 조회 중에 초기화되면 false 반환
  const load = useCallback(async () => {
    const current = session.current
    loaded.current = false
    try {
      const next = await fetchBudget()
      if (current !== session.current) return false
      latest.current = next
      saved.current = next
      setBudget(next)
      setLoadError(false)
      loaded.current = true
    } catch {
      if (current !== session.current) return false
      setBudget(emptyBudget())
      setLoadError(true)
    }
    return true
  }, [])

  // 예산 조회에 실패했을 때 다시 불러오기
  const reload = async () => {
    setReloading(true)
    if (await load()) setReloading(false)
  }

  // 로그아웃할 때 예산 상태 초기화
  const reset = useCallback(() => {
    session.current += 1
    loaded.current = false
    setBudget(emptyBudget())
    setLoadError(false)
    setReloading(false)
    setSaveError(null)
  }, [])

  const update = (patch: Partial<Budget>) => setBudget((b) => ({ ...b, ...patch }))

  // 대기 중인 변경을 바로 저장하며, 도중에 초기화되면 expired 반환
  const flush = useCallback(async (): Promise<'saved' | 'failed' | 'expired'> => {
    const current = session.current
    let ok = true
    saveQueue.current = saveQueue.current.then(async () => {
      if (!hasUnsaved()) return
      const target = latest.current
      try {
        await saveBudget(target)
        if (current === session.current) {
          saved.current = target
          // 대기 중인 자동 재시도는 저장할 것이 없어 알림을 지우지 않으므로 여기서 해제
          setSaveError(null)
        }
      } catch {
        ok = false
      }
    })
    await saveQueue.current
    if (current !== session.current) return 'expired'
    return ok ? 'saved' : 'failed'
  }, [hasUnsaved])

  useEffect(() => { latest.current = budget }, [budget])

  // 저장하지 않은 변경이 있으면 탭을 닫거나 새로고침하기 전에 경고
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (hasUnsaved()) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [hasUnsaved])

  // 변경 후 400ms 동안 추가 입력이 없으면 자동 저장하고, 실패하면 간격을 늘려 다시 시도
  useEffect(() => {
    // 불러온 직후처럼 이미 서버에 반영된 예산은 저장하지 않음
    if (!userId || !loaded.current || budget === saved.current) return
    const current = session.current
    // 예산이 다시 바뀌거나 로그아웃하면 이전 값의 저장과 재시도를 중단
    let cancelled = false
    let timer: number
    const save = (retry: number) => {
      saveQueue.current = saveQueue.current.then(async () => {
        if (cancelled || budget === saved.current) return
        try {
          await saveBudget(budget)
          if (current === session.current) saved.current = budget
          if (!cancelled) setSaveError(null)
        } catch (e) {
          if (cancelled) return
          if (!isRetryable(e)) return setSaveError('failed')
          setSaveError('retrying')
          timer = window.setTimeout(() => save(retry + 1), Math.min(RETRY_BASE_MS * 2 ** retry, RETRY_MAX_MS))
        }
      })
    }
    timer = window.setTimeout(() => save(0), SAVE_DELAY_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [userId, budget])

  return { budget, update, load, reload, reset, flush, loadError, reloading, saveError }
}
