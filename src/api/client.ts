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

const TOKEN_KEY = 'accessToken'

let onUnauthorized: (() => void) | null = null
let refreshing: Promise<boolean> | null = null

// 액세스 토큰은 localStorage 에 보관
export const getAccessToken = () => localStorage.getItem(TOKEN_KEY)
export const setAccessToken = (t: string | null) => {
  if (t) localStorage.setItem(TOKEN_KEY, t)
  else localStorage.removeItem(TOKEN_KEY)
}
export const setUnauthorizedHandler = (fn: (() => void) | null) => { onUnauthorized = fn }

// 서버 에러 응답에서 메시지 추출
const errorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message
  return fallback
}

// 공통 요청 헤더 생성
const headers = (json: boolean): HeadersInit => {
  const token = getAccessToken()
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

// 쿠키를 포함해 요청 전송
const send = (path: string, method: string, body?: unknown, signal?: AbortSignal) =>
  fetch(`${BASE}${path}`, {
    method,
    headers: headers(body !== undefined),
    credentials: 'include',
    signal,
    body: body === undefined ? undefined : JSON.stringify(body),
  })

// 서버가 refresh 쿠키를 거절한 상태 코드
const REJECTED = [400, 401, 403]

// 동시에 여러 요청이 401 이어도 refresh 는 한 번만 수행
// 세션이 끝났으면 false를 반환하고, 네트워크나 서버 장애는 세션이 남아 있을 수 있으므로 에러 발생
export function refreshAccessToken(): Promise<boolean> {
  refreshing ??= fetch(`${BASE}/api/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      if (REJECTED.includes(res.status)) return false
      if (!res.ok) throw new ApiError(`로그인 상태를 확인하지 못했어요 (${res.status})`, res.status)
      const json = (await res.json()) as Envelope<{ accessToken: string }>
      const token = json.data?.accessToken ?? null
      setAccessToken(token)
      return Boolean(token)
    })
    .finally(() => { refreshing = null })
  return refreshing
}

// 401 이어도 재발급을 시도하지 않는 인증 요청
const NO_REFRESH = ['/api/auth/signup', '/api/auth/signin', '/api/auth/refresh', '/api/auth/signout']

// 401 이면 refresh 후 재시도하고, 세션이 끝났으면 로그아웃 처리
export async function authedFetch(path: string, method: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  let res = await send(path, method, body, signal)
  if (res.status === 401 && !NO_REFRESH.includes(path)) {
    if (await refreshAccessToken()) res = await send(path, method, body, signal)
    else {
      setAccessToken(null)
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
