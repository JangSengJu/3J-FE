// 세션을 확인하는 동안 보여주는 로딩 화면
export default function Loading() {
  return (
    <div className="c-page c-loading" role="status">
      <i aria-hidden="true" />
      <p>불러오는 중…</p>
    </div>
  )
}
