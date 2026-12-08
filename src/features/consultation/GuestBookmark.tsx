import { Bookmark } from 'lucide-react'

export function GuestBookmark({arrival = false}: {arrival?: boolean}) {
  return <div className={'guest-bookmark' + (arrival ? ' guest-bookmark--arrival' : '')}>
    <Bookmark className="guest-bookmark-mark" size={21} strokeWidth={1.45} aria-hidden="true"/>
    <p><strong>Dùng lại trình duyệt này để mở thư.</strong> Nếu đổi trình duyệt hoặc xóa cookie, bạn sẽ mất quyền mở các thư cũ.</p>
  </div>
}
