import type { ReactNode } from 'react'

interface Props {
  title: string
  children: ReactNode
  action?: ReactNode // 설명 뒤에 두는 버튼
}

// 제목과 설명으로 구성한 경고 배너
export default function Alert({ title, children, action }: Props) {
  return (
    <div className="d-alert" role="alert">
      <b>{title}</b>
      <span>{children}</span>
      {action}
    </div>
  )
}
