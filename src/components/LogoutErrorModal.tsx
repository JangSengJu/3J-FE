interface Props {
  onRetry: () => void
  onClose: () => void
}

// 로그아웃 실패를 알리는 모달
export default function LogoutErrorModal({ onRetry, onClose }: Props) {
  return (
    <div className="d-modal" role="alertdialog" aria-modal="true" aria-labelledby="logout-error-title">
      <div className="d-card d-form">
        <h2 id="logout-error-title">로그아웃 실패</h2>
        <p>로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.</p>
        <div className="d-inline d-actions">
          <button type="button" className="d-pill" onClick={onClose}>닫기</button>
          <button type="button" className="d-pill solid" autoFocus onClick={onRetry}>다시 시도</button>
        </div>
      </div>
    </div>
  )
}
