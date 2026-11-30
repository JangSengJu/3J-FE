import { authedFetch, request } from './client'
import type { Budget } from '../data/catalog'
import type { Recommendation } from '../data/recommend'
import { totalCost } from '../utils/money'

// 예산 데이터를 AI 요청 형식으로 변환
const toInput = (b: Budget) => ({
  limit: b.limit,
  total: totalCost(b.resources),
  purpose: b.purpose,
  resources: b.resources.map(({ id, name, type, cost, usage, need, meta }) => ({
    id, name, type, cost, usage, need, meta, note: b.notes[name] ?? '',
  })),
})

// AI 절감 추천 요청
export async function fetchRecommendations(b: Budget, signal?: AbortSignal): Promise<{ recommendations: Recommendation[]; fallback: boolean }> {
  const data = await request<{ recommendations?: Recommendation[]; fallback?: boolean }>(
    'POST', '/api/ai/recommend', { input: toInput(b) }, signal,
  )
  return { recommendations: data.recommendations ?? [], fallback: Boolean(data.fallback) }
}

// 청크가 delta 값을 가진 JSON이면 그 값을 쓰고 아니면 원문 그대로 사용
const chunkText = (data: string) => {
  try {
    const v: unknown = JSON.parse(data)
    if (v && typeof v === 'object' && 'delta' in v && typeof v.delta === 'string') return v.delta
  } catch { /* 일반 텍스트 */ }
  return data
}

// SSE 보고서를 청크 단위로 받아 누적 텍스트를 onText에 전달
export async function streamReport(b: Budget, recs: Recommendation[], onText: (text: string) => void, signal?: AbortSignal): Promise<void> {
  const res = await authedFetch('/api/ai/report', 'POST', { input: toInput(b), recommendations: recs }, signal)
  if (!res.ok || !res.body) throw new Error(`보고서 생성에 실패했어요 (${res.status})`)

  // 응답 스트림을 텍스트로 읽고 빈 줄 기준으로 이벤트 분리
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buf = ''
  let text = ''
  // 서버는 정상 완료일 때만 [DONE]을 보냄
  let completed = false
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += value
    const events = buf.split(/\r?\n\r?\n/)
    // 아직 덜 받은 마지막 조각은 버퍼에 보관
    buf = events.pop() ?? ''
    for (const ev of events) {
      const lines = ev.split(/\r?\n/)
      // 서버가 생성 중 실패를 알리는 이벤트는 본문에 넣지 않고 에러 처리
      if (lines.some((l) => /^event: ?error$/.test(l))) throw new Error('보고서 생성에 실패했어요')
      const data = lines.filter((l) => l.startsWith('data:')).map((l) => l.slice(5).replace(/^ /, '')).join('\n')
      if (data === '[DONE]') completed = true
      if (!data || data === '[DONE]') continue
      text += chunkText(data)
      onText(text)
    }
  }
  if (!completed) throw new Error('보고서가 완성되기 전에 연결이 끊겼어요')
}
