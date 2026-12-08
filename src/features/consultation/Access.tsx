import { useState, type FormEvent, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useDemo } from '../../app/demoStore'
import { actionError, liveConsultation } from '../../app/consultationApi'

export function Access({role, children}: {role: 'teacher'; children: ReactNode}) {
  const {consultation} = useDemo()
  if (!liveConsultation) return children
  if (!consultation.ready) return <p role="status">Đang kiểm tra phiên đăng nhập…</p>
  if (consultation.sessionError) return <div className="paper stack"><p role="alert">{consultation.sessionError}</p><button className="button secondary" onClick={consultation.checkSession}>Thử kết nối lại</button></div>
  if (consultation.account && consultation.account.role !== role) {
    return <div className="paper stack session-form" role="alert">
      <h2>Không có quyền truy cập</h2>
      <p>Tài khoản hiện tại không có quyền vào khu vực giáo viên. Vui lòng đăng xuất và đăng nhập bằng tài khoản giáo viên được cấp quyền.</p>
      <div className="actions"><SignOut/><Link className="button secondary" to="/">Về trang chủ</Link></div>
    </div>
  }
  if (consultation.account?.role !== role) return <SignInForm role={role}/>
  return children
}

export function SignInForm({role}: {role: 'teacher'}) {
  const {consultation} = useDemo()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const navigate = useNavigate()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    if (busy) return
    setBusy(true)
    setStatus('')
    try {
      const user = await consultation.signIn(String(fields.get('email')), String(fields.get('password')))
      if (user.role !== role) {
        await consultation.signOut()
        setStatus('Hãy dùng tài khoản giáo viên.')
      } else if (location.pathname === '/teacher/login') {
        navigate('/teacher', {replace:true})
      }
    } catch (error) {setStatus(actionError(error))}
    finally {setBusy(false)}
  }
  return <form className="paper stack session-form" onSubmit={submit}>
    <h2>Đăng nhập Studio</h2>
    <p>Sử dụng tài khoản được cấp cho bạn.</p>
    <label className="field">Email<input type="email" name="email" autoComplete="username" required/></label>
    <label className="field">Mật khẩu
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input style={{ flex: 1 }} type={showPassword ? 'text' : 'password'} name="password" autoComplete="current-password" required/>
        <button type="button" className="icon-button" aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShowPassword(v => !v)}>
          {showPassword ? <EyeOff size={18} aria-hidden="true"/> : <Eye size={18} aria-hidden="true"/>}
        </button>
      </div>
    </label>
    {status && <p className="field-error" role="alert">{status}</p>}
    <button className="button primary" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
    <Link className="text-link" to="/inbox">Mở hộp thư học sinh</Link>
  </form>
}

export function SignOut() {
  const {consultation} = useDemo()
  const [error,setError] = useState('')
  if (!liveConsultation || !consultation.account) return null
  return <><button type="button" className="button secondary" onClick={() => {
    setError('')
    void consultation.signOut().catch(reason => setError(actionError(reason)))
  }}>Đăng xuất</button>{error && <small role="alert">{error}</small>}</>
}
