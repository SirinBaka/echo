import { useEchoFeatureStatus } from '../../app/echoFeatures'

export function SupportFeatureState({status}: {status:ReturnType<typeof useEchoFeatureStatus>}) {
  if (status==='loading') return <p role="status" className="muted">Đang kiểm tra trạng thái tính năng…</p>
  if (status==='unavailable') return <div className="actions">
    <p role="alert">Chưa thể kiểm tra tính năng. Vui lòng tải lại trang.</p>
    <button className="button secondary" type="button" onClick={()=>window.location.reload()}>Tải lại trang</button>
  </div>
  if (status==='disabled') return <p className="muted">Tính năng này chưa được bật.</p>
  return null
}
