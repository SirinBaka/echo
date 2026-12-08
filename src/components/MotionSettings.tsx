import { useMotionPreference, type MotionSelection } from '../motion/preference'

const options: Array<[MotionSelection, string]> = [
  ['fluid', 'Fluid · Đầy đủ'],
  ['gentle', 'Gentle · Nhẹ nhàng'],
  ['minimal', 'Minimal · Giảm chuyển động'],
]

export function MotionSettings() {
  const {selection, setSelection, systemReduced} = useMotionPreference()
  return <label className="field motion-settings">
    Hiệu ứng chuyển động
    <select value={selection} onChange={event => setSelection(event.target.value as MotionSelection)}>
      {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
    {systemReduced && <small>Đang áp dụng giảm chuyển động theo cài đặt thiết bị.</small>}
  </label>
}
