import { request, timeoutSignal } from './client'
import { emptyBudget, type Budget, type BillingUnit, type Resource } from '../data/catalog'

interface ResourceDto {
  id: string
  name: string
  type: string
  unit: string
  cost: number
  usage: string
  need: string
  meta: string
}

interface BudgetDto {
  resources: ResourceDto[]
  limit: number
  notes: Record<string, string>
  purpose: string
}

// 화면 데이터를 서버 저장 형식으로 변환
const toDto = (b: Budget): BudgetDto => ({
  limit: b.limit,
  notes: b.notes,
  purpose: b.purpose,
  resources: b.resources.map(({ id, name, type, unit, cost, usage, need, meta }) => ({ id, name, type, unit, cost, usage, need, meta })),
})

// 서버는 option과 qty를 저장하지 않으므로 meta 문자열에서 복원
const fromDto = (r: ResourceDto): Resource => {
  const [, option = '', qtyText = ''] = r.meta.split(' · ')
  return {
    ...r,
    unit: r.unit as BillingUnit,
    option,
    qty: Number(qtyText.split(' ')[0].replace(/,/g, '')) || 0,
  }
}

// 예산을 조회하고 없거나 빠진 값은 기본값 사용
export async function fetchBudget(): Promise<Budget> {
  const { budget } = await request<{ budget?: BudgetDto }>('GET', '/api/budget')
  if (!budget) return emptyBudget()
  const base = emptyBudget()
  return {
    resources: (budget.resources ?? []).map(fromDto),
    limit: budget.limit ?? base.limit,
    notes: budget.notes ?? {},
    purpose: budget.purpose ?? '',
  }
}

// 예산을 저장하며, 응답이 없으면 뒤의 저장과 로그아웃이 멈추지 않도록 시간 제한
export const saveBudget = (b: Budget) => request<unknown>('PUT', '/api/budget', toDto(b), timeoutSignal())
