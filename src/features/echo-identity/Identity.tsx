import { useState, type FormEvent } from 'react'
import { LockKeyhole } from 'lucide-react'
import { actionError, api } from '../../app/consultationApi'
import { useEchoFeature } from '../../app/echoFeatures'
import { PageHeading, TextLink } from '../../components/ui'
import './identity.css'

function RecoveryKey({secret}: {secret: string}) {
  const [visible, setVisible] = useState(false)
  const [feedback, setFeedback] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(secret)
      setFeedback('Đã sao chép mã.')
    } catch {
      setVisible(true)
      setFeedback('Bạn có thể chọn và sao chép mã đang hiển thị.')
    }
  }
  return <div className="stack">
    <p>Mã này mở được hộp thư. Hãy lưu ở nơi riêng tư và giữ kín. Mã cũ sẽ hết hiệu lực mỗi khi tạo mã mới hoặc khôi phục.</p>
    {visible && <code className="echo-recovery-key">{secret}</code>}
    <div className="actions">
      <button type="button" className="button secondary" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? 'Ẩn mã' : 'Hiện mã'}</button>
      <button type="button" className="button secondary" onClick={() => void copy()}>Sao chép mã</button>
    </div>
    <p role="status">{feedback}</p>
  </div>
}

export function IdentityCard({caseId}: {caseId?: string}) {
  const enabled = useEchoFeature('echoIdentity')
  const [secret, setSecret] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!enabled) return null
  async function issue() {
    setBusy(true)
    setError('')
    try {
      const {key} = await api<{key:string}>('/guest/recovery/key', 'POST')
      setSecret(key)
    } catch (failure) {
      setError(actionError(failure))
    } finally {
      setBusy(false)
      setConfirm(false)
    }
  }
  return <section className="paper stack echo-identity-card">
    <h2><LockKeyhole size={20} aria-hidden="true"/> ECHO-ID</h2>
    {caseId && <p>Mã hồ sơ <strong>{caseId}</strong></p>}
    <p>Lưu mã khôi phục để mở lại hộp thư trên trình duyệt khác.</p>
    {secret ? <><RecoveryKey key={secret} secret={secret}/><button type="button" className="button secondary" onClick={() => setSecret('')}>Đóng thẻ mã</button></> :
      <div className="actions">
        {confirm ? <><p>Tạo mã mới sẽ thay thế mã khôi phục đã lưu trước đây.</p>
          <button type="button" className="button primary" disabled={busy} onClick={() => void issue()}>Xác nhận tạo mã</button>
          <button type="button" className="button secondary" disabled={busy} onClick={() => setConfirm(false)}>Hủy</button></> :
          <button type="button" className="button secondary" onClick={() => setConfirm(true)}>Tạo mã khôi phục</button>}
      </div>}
    {error && <p role="alert">{error}</p>}
  </section>
}

export function RecoveryLink() {
  return useEchoFeature('echoIdentity') ? <TextLink to="/inbox/recover">Tìm lại hộp thư</TextLink> : null
}

export default function RecoveryPage() {
  const enabled = useEchoFeature('echoIdentity')
  const [key, setKey] = useState('')
  const [replacement, setReplacement] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function recover(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await api<{key:string}>('/guest/recovery', 'POST', {key})
      setKey('')
      setReplacement(result.key)
    } catch (failure) {
      setError(actionError(failure))
    } finally {setBusy(false)}
  }
  return <div className="wrap inner-page">
    <PageHeading title="Tìm lại hộp thư của bạn" description="Dùng mã khôi phục ECHO-ID đã lưu để mở lại hộp thư. Nếu mất mã và phiên trình duyệt cũ, có thể bạn sẽ không mở lại được hộp thư."/>
    {enabled && (replacement ? <section className="paper stack echo-identity-card">
      <h2>Đã khôi phục hộp thư</h2>
      <p>Các phiên web cũ đã hết hiệu lực. Hãy lưu mã mới trước khi rời trang.</p>
      <RecoveryKey secret={replacement}/>
      <a href="/inbox" className="button primary">Mở hộp thư</a>
    </section> : <form className="paper stack echo-identity-card" onSubmit={recover} autoComplete="off">
      <label className="field">Mã khôi phục<input required type="password" autoComplete="off" spellCheck={false} value={key} maxLength={55} onChange={event => setKey(event.target.value)}/></label>
      <p>Khôi phục sẽ đăng xuất các phiên web cũ của hộp thư đang được tìm lại và thay mã đã dùng.</p>
      <button className="button primary" disabled={busy}>{busy?'Đang khôi phục…':'Khôi phục hộp thư'}</button>
      {error && <p role="alert">{error}</p>}
    </form>)}
    <TextLink to="/inbox">Về hộp thư</TextLink>
  </div>
}
