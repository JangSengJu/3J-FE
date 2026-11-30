import type { ReactNode } from 'react'

interface Props {
  title: string
  sub: string
  action?: ReactNode // 오른쪽에 두는 배지나 버튼
}

// 카드 상단의 제목과 부제목
export default function CardHeader({ title, sub, action }: Props) {
  return (
    <div className="d-cardhead">
      <div>
        <h2>{title}</h2>
        <p>{sub}</p>
      </div>
      {action}
    </div>
  )
}
