// 공통 fetch 클라이언트로 Bearer 액세스 토큰을 사용하고 401이면 refresh 쿠키로 한 번 재발급한 뒤 재시도
const BASE = import.meta.env.VITE_API_BASE_URL ?? ''

interface Envelope<T> {
  success: boolean
  data?: T
  error?: unknown
}

// HTTP 상태 코드를 담는 API 에러
export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

let accessToken: string | null = null
let onUnauthorized: (() => void) | null = null
let refreshing: Promise<boolean> | null = null

export const setAccessToken = (t: string | null) => { accessToken = t }
export const setUnauthorizedHandler = (fn: (() => void) | null) => { onUnauthorized = fn }

// 서버 에러 응답에서 메시지 추출
const errorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message
  return fallback
}

// 공통 요청 헤더 생성
const headers = (json: boolean): HeadersInit => ({
  ...(json ? { 'Content-Type': 'application/json' } : {}),
  ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
})

// 쿠키를 포함해 요청 전송
const send = (path: string, method: string, body?: unknown, signal?: AbortSignal) =>
  fetch(`${BASE}${path}`, {
    method,
    headers: headers(body !== undefined),
    credentials: 'include',
    signal,
    body: body === undefined ? undefined : JSON.stringify(body),
  })

// 동시에 여러 요청이 401 이어도 refresh 는 한 번만 수행
export function refreshAccessToken(): Promise<boolean> {
  refreshing ??= fetch(`${BASE}/api/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      if (!res.ok) return false
      const json = (await res.json()) as Envelope<{ accessToken: string }>
      accessToken = json.data?.accessToken ?? null
      return Boolean(accessToken)
    })
    .catch(() => false)
    .finally(() => { refreshing = null })
  return refreshing
}

// 401 이면 refresh 후 재시도 실패하면 로그아웃 처리
export async function authedFetch(path: string, method: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  let res = await send(path, method, body, signal)
  if (res.status === 401 && !path.startsWith('/api/auth/')) {
    if (await refreshAccessToken()) res = await send(path, method, body, signal)
    else {
      accessToken = null
      onUnauthorized?.()
    }
  }
  return res
}

// 응답을 검사해 data만 반환하고 실패하면 ApiError 발생
export async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await authedFetch(path, method, body, signal)
  let json: Envelope<T> | null = null
  try { json = (await res.json()) as Envelope<T> } catch { /* 본문 없음 */ }
  if (!res.ok || !json?.success) {
    throw new ApiError(errorMessage(json?.error, `요청에 실패했어요 (${res.status})`), res.status)
  }
  return json.data as T
}
