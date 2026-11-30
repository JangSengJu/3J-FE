import { request, setAccessToken, authedFetch, refreshAccessToken, ApiError } from './client'

export interface ApiUser {
  id: string
  createdAt: string
}

// 회원가입
export const signUp = (id: string, password: string) =>
  request<{ user: ApiUser }>('POST', '/api/auth/signup', { id, password })

// 로그인 후 액세스 토큰 저장
export async function signIn(id: string, password: string) {
  const data = await request<{ accessToken: string; user: ApiUser }>('POST', '/api/auth/signin', { id, password })
  setAccessToken(data.accessToken)
  return data.user
}

// 서버 로그아웃에 성공해야 토큰을 삭제하고 실패하면 ApiError 발생
export async function signOut() {
  const send = () => authedFetch('/api/auth/signout', 'POST')
  let res = await send()
  if (res.status === 401) {
    // 액세스 토큰이 만료됐으면 재발급 후 다시 시도하고, 재발급도 안 되면 이미 끝난 세션
    if (await refreshAccessToken()) res = await send()
    else return setAccessToken(null)
  }
  if (!res.ok) throw new ApiError(`로그아웃에 실패했어요 (${res.status})`, res.status)
  setAccessToken(null)
}

// 새로고침 시 refresh 쿠키로 세션 복구
export async function restoreSession(): Promise<ApiUser | null> {
  if (!(await refreshAccessToken())) {
    setAccessToken(null)
    return null
  }
  try { return (await request<{ user: ApiUser }>('GET', '/api/auth/me')).user } catch { return null }
}
