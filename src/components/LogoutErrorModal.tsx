interface Props {
  unsaved: boolean // 변경 사항 저장에 실패해 로그아웃을 멈춘 경우
  onRetry: () => void
  onDiscard: () => void
  onClose: () => void
}

// 로그아웃 실패를 알리는 모달
export default function LogoutErrorModal({ unsaved, onRetry, onDiscard, onClose }: Props) {
  return (
    <div className="d-modal" role="alertdialog" aria-modal="true" aria-labelledby="logout-error-title">
      <div className="d-card d-form">
        <h2 id="logout-error-title">로그아웃 실패</h2>
        <p>
          {unsaved
            ? '변경 사항을 저장하지 못해 로그아웃을 멈췄어요. 저장하지 않고 로그아웃하면 변경 내용이 사라져요.'
            : '로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.'}
        </p>
        <div className="d-inline d-actions">
          <button type="button" className="d-pill" onClick={onClose}>닫기</button>
          {unsaved && <button type="button" className="d-pill" onClick={onDiscard}>저장 안 하고 로그아웃</button>}
          <button type="button" className="d-pill solid" autoFocus onClick={onRetry}>다시 시도</button>
        </div>
      </div>
    </div>
  )
}
