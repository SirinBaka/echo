import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { LockKeyhole, ShieldCheck, X } from 'lucide-react'
import {
  clearStudentProfile,
  createStudentProfile,
  isValidPin,
  loadStudentProfile,
  PIN_LENGTH,
  updateStudentPin,
  verifyStudentPin,
  type StudentProfile,
} from './pinStorage'
import './student-pin.css'

interface ChallengeState {
  reason: string
  onVerified: () => void
  onCancel?: () => void
}

interface StudentPinContextValue {
  profile: StudentProfile | null
  requestUnlock: (reason: string, onVerified: () => void, onCancel?: () => void) => void
  openChangePin: () => void
  resetProfile: () => void
}

const StudentPinContext = createContext<StudentPinContextValue | null>(null)

function PinBoxes({
  value,
  onChange,
  disabled,
  shake,
  autoFocus,
  label,
}: {
  value: string
  onChange: (next: string) => void
  disabled?: boolean
  shake?: boolean
  autoFocus?: boolean
  label: string
}) {
  const inputs = useRef<Array<HTMLInputElement | null>>([])
  const digits = Array.from({ length: PIN_LENGTH }, (_, i) => value[i] ?? '')

  useEffect(() => {
    if (autoFocus) inputs.current[0]?.focus()
  }, [autoFocus])

  function setDigit(index: number, raw: string) {
    const clean = raw.replace(/\D/g, '')
    if (!clean) {
      const next = digits.map((d, i) => (i === index ? '' : d)).join('')
      onChange(next)
      return
    }
    if (clean.length > 1) {
      const pasted = clean.slice(0, PIN_LENGTH)
      onChange(pasted)
      inputs.current[Math.min(pasted.length, PIN_LENGTH - 1)]?.focus()
      return
    }
    const arr = [...digits]
    arr[index] = clean
    onChange(arr.join(''))
    if (index < PIN_LENGTH - 1) inputs.current[index + 1]?.focus()
  }

  return (
    <div className={'pin-boxes' + (shake ? ' pin-boxes--shake' : '')} role="group" aria-label={label}>
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={node => { inputs.current[index] = node }}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={PIN_LENGTH}
          disabled={disabled}
          aria-label={`${label} số ${index + 1}`}
          className="pin-box"
          value={digit}
          onChange={event => setDigit(index, event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Backspace' && !digits[index] && index > 0) {
              inputs.current[index - 1]?.focus()
            }
          }}
        />
      ))}
    </div>
  )
}

function WelcomeOnboardingDialog({ onComplete }: { onComplete: (profile: StudentProfile) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const cleanName = name.trim()
    if (!cleanName) {
      setError('Bạn hãy nhập tên hoặc biệt danh muốn được gọi nhé.')
      return
    }
    if (!isValidPin(pin)) {
      setError(`Vui lòng nhập đủ ${PIN_LENGTH} chữ số cho mã PIN.`)
      return
    }
    if (pin !== confirmPin) {
      setError('Hai lần nhập mã PIN chưa khớp nhau.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const created = await createStudentProfile(cleanName, pin)
      onComplete(created)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Chưa thể lưu thông tin, bạn thử lại nhé.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog pin-dialog"
      aria-labelledby="pin-welcome-title"
      onCancel={event => event.preventDefault()}
    >
      <form className="dialog-inner stack" onSubmit={event => void submit(event)} noValidate>
        <div className="pin-dialog-head">
          <div>
            <span className="eyebrow"><ShieldCheck size={15} aria-hidden="true" /> Chào mừng đến với ECHO</span>
            <h2 id="pin-welcome-title">Bạn tên là gì?</h2>
          </div>
        </div>
        <p className="pin-dialog-lead">
          Hãy để lại tên (hoặc biệt danh) và tạo mã PIN {PIN_LENGTH} số để giữ riêng tư khi mở thông báo và thư phản hồi của bạn.
        </p>

        <label className="field">
          <span>Tên hoặc biệt danh của bạn</span>
          <input
            type="text"
            maxLength={40}
            required
            autoFocus
            placeholder="Ví dụ: Minh Anh, Mây nhỏ..."
            value={name}
            onChange={event => { setName(event.target.value); setError('') }}
          />
        </label>

        <div className="field">
          <span>Tạo mã PIN ({PIN_LENGTH} chữ số)</span>
          <PinBoxes label="Mã PIN mới" value={pin} onChange={next => { setPin(next); setError('') }} disabled={busy} />
        </div>

        <div className="field">
          <span>Nhập lại mã PIN để xác nhận</span>
          <PinBoxes label="Xác nhận mã PIN" value={confirmPin} onChange={next => { setConfirmPin(next); setError('') }} disabled={busy} />
        </div>

        {error && <p className="pin-error" role="alert">{error}</p>}

        <div className="actions pin-actions">
          <button type="submit" className="button primary" disabled={busy || !name.trim() || !isValidPin(pin) || !isValidPin(confirmPin)}>
            {busy ? 'Đang lưu...' : 'Bắt đầu vào khu vườn'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

function PinChallengeDialog({
  profile,
  challenge,
  onClose,
  onReset,
}: {
  profile: StudentProfile
  challenge: ChallengeState
  onClose: () => void
  onReset: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const checkPin = useCallback(async (candidate: string) => {
    if (!isValidPin(candidate) || busy) return
    setBusy(true)
    setError('')
    try {
      const ok = await verifyStudentPin(profile, candidate)
      if (ok) {
        const callback = challenge.onVerified
        onClose()
        callback()
      } else {
        setError('Mã PIN chưa đúng. Bạn thử nhập lại nhé.')
        setShake(true)
        setPin('')
        window.setTimeout(() => setShake(false), 360)
      }
    } finally {
      setBusy(false)
    }
  }, [busy, challenge.onVerified, onClose, profile])

  useEffect(() => {
    if (pin.length === PIN_LENGTH) void checkPin(pin)
  }, [pin, checkPin])

  function cancel() {
    const onCancel = challenge.onCancel
    onClose()
    onCancel?.()
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog pin-dialog"
      aria-labelledby="pin-challenge-title"
      onCancel={event => { event.preventDefault(); cancel() }}
      onClick={event => { if (event.target === dialogRef.current) cancel() }}
    >
      <div className="dialog-inner stack">
        <div className="pin-dialog-head">
          <div>
            <span className="eyebrow"><LockKeyhole size={15} aria-hidden="true" /> Xác thực riêng tư</span>
            <h2 id="pin-challenge-title">Nhập mã PIN của {profile.name}</h2>
          </div>
          <button type="button" className="icon-button" aria-label="Đóng" onClick={cancel}><X size={20} /></button>
        </div>
        <p className="pin-dialog-lead">Vui lòng nhập mã PIN {PIN_LENGTH} số để {challenge.reason}.</p>

        <PinBoxes
          label="Nhập mã PIN"
          value={pin}
          onChange={next => { setPin(next); setError('') }}
          disabled={busy}
          shake={shake}
          autoFocus
        />

        {error && <p className="pin-error" role="alert">{error}</p>}

        {confirmReset ? (
          <div className="pin-reset-box">
            <p className="muted">Đặt lại mã PIN sẽ xóa tên &amp; PIN hiện tại trên trình duyệt này để bạn tạo mã mới.</p>
            <div className="actions pin-actions">
              <button type="button" className="quiet-button" onClick={() => setConfirmReset(false)}>Hủy</button>
              <button type="button" className="button secondary" onClick={onReset}>Đặt lại PIN</button>
            </div>
          </div>
        ) : (
          <div className="actions pin-actions pin-actions--spread">
            <button type="button" className="quiet-button" onClick={() => setConfirmReset(true)}>Quên mã PIN?</button>
            <div className="actions">
              <button type="button" className="quiet-button" onClick={cancel}>Để sau</button>
              <button type="button" className="button primary" disabled={busy || !isValidPin(pin)} onClick={() => void checkPin(pin)}>
                {busy ? 'Đang kiểm tra...' : 'Mở khóa'}
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  )
}

function ChangePinDialog({
  profile,
  onUpdated,
  onClose,
}: {
  profile: StudentProfile
  onUpdated: (next: StudentProfile) => void
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(profile.name)
  const [oldPin, setOldPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!name.trim()) {
      setError('Vui lòng nhập tên hoặc biệt danh của bạn.')
      return
    }
    if (!isValidPin(oldPin) || !isValidPin(newPin)) {
      setError(`Mã PIN cần gồm đúng ${PIN_LENGTH} chữ số.`)
      return
    }
    if (newPin !== confirmPin) {
      setError('Hai lần nhập mã PIN mới chưa khớp nhau.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const updated = await updateStudentPin(profile, oldPin, newPin, name)
      onUpdated(updated)
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Chưa thể cập nhật mã PIN.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog pin-dialog"
      aria-labelledby="pin-change-title"
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === dialogRef.current) onClose() }}
    >
      <form className="dialog-inner stack" onSubmit={event => void submit(event)} noValidate>
        <div className="pin-dialog-head">
          <div>
            <span className="eyebrow"><LockKeyhole size={15} aria-hidden="true" /> Bảo mật cá nhân</span>
            <h2 id="pin-change-title">Đổi tên &amp; mã PIN</h2>
          </div>
          <button type="button" className="icon-button" aria-label="Đóng" onClick={onClose}><X size={20} /></button>
        </div>

        <label className="field">
          <span>Tên hoặc biệt danh</span>
          <input type="text" maxLength={40} required value={name} onChange={event => { setName(event.target.value); setError('') }} />
        </label>

        <div className="field">
          <span>Mã PIN hiện tại</span>
          <PinBoxes label="Mã PIN hiện tại" value={oldPin} onChange={next => { setOldPin(next); setError('') }} disabled={busy} autoFocus />
        </div>

        <div className="field">
          <span>Mã PIN mới ({PIN_LENGTH} chữ số)</span>
          <PinBoxes label="Mã PIN mới" value={newPin} onChange={next => { setNewPin(next); setError('') }} disabled={busy} />
        </div>

        <div className="field">
          <span>Nhập lại mã PIN mới</span>
          <PinBoxes label="Xác nhận mã PIN mới" value={confirmPin} onChange={next => { setConfirmPin(next); setError('') }} disabled={busy} />
        </div>

        {error && <p className="pin-error" role="alert">{error}</p>}

        <div className="actions pin-actions">
          <button type="button" className="quiet-button" onClick={onClose}>Hủy</button>
          <button type="submit" className="button primary" disabled={busy || !name.trim() || !isValidPin(oldPin) || !isValidPin(newPin) || !isValidPin(confirmPin)}>
            {busy ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

export function StudentPinProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<StudentProfile | null>(() => loadStudentProfile())
  const [challenge, setChallenge] = useState<ChallengeState | null>(null)
  const [changing, setChanging] = useState(false)

  const requestUnlock = useCallback((reason: string, onVerified: () => void, onCancel?: () => void) => {
    if (!profile) {
      onCancel?.()
      return
    }
    setChallenge({ reason, onVerified, onCancel })
  }, [profile])

  const openChangePin = useCallback(() => {
    if (profile) setChanging(true)
  }, [profile])

  const resetProfile = useCallback(() => {
    clearStudentProfile()
    setProfile(null)
    setChallenge(null)
    setChanging(false)
  }, [])

  return (
    <StudentPinContext.Provider value={{ profile, requestUnlock, openChangePin, resetProfile }}>
      {children}
      {!profile && <WelcomeOnboardingDialog onComplete={created => setProfile(created)} />}
      {profile && challenge && (
        <PinChallengeDialog
          key={challenge.reason}
          profile={profile}
          challenge={challenge}
          onClose={() => setChallenge(null)}
          onReset={resetProfile}
        />
      )}
      {profile && changing && (
        <ChangePinDialog
          profile={profile}
          onUpdated={updated => setProfile(updated)}
          onClose={() => setChanging(false)}
        />
      )}
    </StudentPinContext.Provider>
  )
}

export function useStudentPin() {
  return useContext(StudentPinContext)
}
