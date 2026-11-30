// 소수점 둘째 자리까지 반올림
export const round2 = (n: number) => Math.round(n * 100) / 100

// 달러 금액 표시
export const formatUsd = (n: number) => `$${n.toFixed(2)}`

// 리소스의 월 비용 합계
export const totalCost = (resources: readonly { cost: number }[]) =>
  round2(resources.reduce((s, r) => s + r.cost, 0))
