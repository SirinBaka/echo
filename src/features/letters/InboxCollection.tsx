import { ArrowRight, Clock3, LayoutGrid, List, Mail, MailOpen, Search, Sprout } from 'lucide-react'
import { RouteMotionLink } from '../../components/RouteMotionLink'
import { Breadcrumb, ButtonLink, StatusLabel } from '../../components/ui'
import { dateLabel, type CaseStatus, type SupportCase } from '../../data/demo'
import { EnvelopeIllustration, LettersStillLife } from './Stationery'
import { moodEmoji } from './PostCounselingMood'
import { countUnreadLetters, lastLetterDate, letterAppearance } from './letterData'

export type LetterFilter = 'all' | 'unread' | CaseStatus
export type LetterLayout = 'envelopes' | 'list'
export type LetterSort = 'latest' | 'oldest'

const filters: Array<[LetterFilter, string]> = [
  ['all', 'Tất cả'], ['unread', 'Chưa đọc'], ['pending', 'Chờ tiếp nhận'], ['accepted', 'Đã tiếp nhận'],
  ['supporting', 'Đang hỗ trợ'], ['responded', 'Đã phản hồi'], ['directMeetingRequired', 'Cần trao đổi trực tiếp'],
]

export function InboxEditorialHeader() {
  return <header className="bl-hero">
    <div className="bl-hero-copy">
      <Breadcrumb items={[{label: 'Hộp thư cảm xúc'}]}/>
      <p className="bl-kicker">Letters from the Garden</p>
      <h1>Những lá thư <em>dịu dàng.</em></h1>
      <p>Nơi những lời chưa nói tìm được tiếng hồi âm, và những câu chuyện được tiếp tục bằng sự lắng nghe.</p>
    </div>
    <div className="bl-hero-art"><LettersStillLife/></div>
  </header>
}

export function InboxOverview({items}: {items: SupportCase[]}) {
  const stats = [
    {icon: Mail, description: 'Lá thư', value: items.length},
    {icon: MailOpen, description: 'Hồi âm chưa đọc', value: items.reduce((sum, item) => sum + countUnreadLetters(item), 0)},
    {icon: Sprout, description: 'Đang hỗ trợ', value: items.filter(item => item.status === 'supporting').length},
    {icon: Clock3, description: 'Chờ tiếp nhận', value: items.filter(item => item.status === 'pending').length},
  ]
  return <dl className="bl-overview" aria-label="Tổng quan hộp thư">{stats.map(({icon: Icon, description, value}) =>
    <div key={description}><Icon aria-hidden="true" size={19} strokeWidth={1.45}/><dt>{description}</dt><dd>{value}</dd></div>)}</dl>
}

type FilterProps = {
  filter: LetterFilter; setFilter: (value: LetterFilter) => void
  query: string; setQuery: (value: string) => void
  sort: LetterSort; setSort: (value: LetterSort) => void
  layout: LetterLayout; setLayout: (value: LetterLayout) => void
}
export function InboxFilters({filter, setFilter, query, setQuery, sort, setSort, layout, setLayout}: FilterProps) {
  return <>
    <div className="bl-filters" role="group" aria-label="Lọc thư">
      {filters.map(([value, label]) => <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
    </div>
    <div className="bl-toolbar">
      <label className="bl-search"><Search size={17} aria-hidden="true"/><input type="search" placeholder="Tìm mã hồ sơ hoặc chủ đề" aria-label="Tìm theo mã hồ sơ hoặc chủ đề" value={query} onChange={event => setQuery(event.target.value)}/></label>
      <div className="bl-view-controls">
        <select aria-label="Sắp xếp thư" value={sort} onChange={event => setSort(event.target.value as LetterSort)}>
          <option value="latest">Mới nhất</option><option value="oldest">Cũ nhất</option>
        </select>
        <div className="bl-view-mode" role="group" aria-label="Cách hiển thị">
          <button type="button" aria-label="Bộ sưu tập phong bì" title="Bộ sưu tập phong bì" aria-pressed={layout === 'envelopes'} onClick={() => setLayout('envelopes')}><LayoutGrid size={17} aria-hidden="true"/></button>
          <button type="button" aria-label="Danh sách" title="Danh sách" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}><List size={19} aria-hidden="true"/></button>
        </div>
      </div>
    </div>
  </>
}

function EnvelopeCard({item}: {item: SupportCase}) {
  const {variant, state} = letterAppearance(item)
  const unread = countUnreadLetters(item)
  const date = lastLetterDate(item)
  return <li><RouteMotionLink className={'bl-envelope-card' + (unread > 0 ? ' bl-envelope-card--unread' : '')} to={'/inbox/' + item.id} state={{letterOpening: true}} aria-labelledby={'bl-open-' + item.id + ' bl-title-' + item.id + ' bl-id-' + item.id}
    aria-describedby={unread ? 'bl-unread-' + item.id : undefined}>
    <div className="bl-card-art"><EnvelopeIllustration variant={variant} state={state}/></div>
    <div className="bl-card-copy">
      <div className="bl-card-meta"><span id={'bl-id-' + item.id}>{item.id}</span><time dateTime={date}>{dateLabel(date)}</time></div>
      <h3 id={'bl-title-' + item.id}>{item.topic}</h3>
      <div className="bl-card-status"><StatusLabel status={item.status}/>{item.postMood && <span className="bl-card-mood" title={'Cảm xúc sau tư vấn: ' + item.postMood.mood}><span aria-hidden="true">{moodEmoji(item.postMood.mood)}</span> {item.postMood.mood}</span>}{unread > 0 && <span className="bl-unread" id={'bl-unread-' + item.id}>Có hồi âm mới từ phòng tư vấn{unread > 1 && ' (' + unread + ')'}</span>}</div>
    </div>
    <span className="bl-card-open" id={'bl-open-' + item.id}>Mở thư <ArrowRight size={16} strokeWidth={1.7} aria-hidden="true"/></span>
  </RouteMotionLink></li>
}

export function EnvelopeCollection({items, layout}: {items: SupportCase[]; layout: LetterLayout}) {
  return <ul className={'bl-collection' + (layout === 'list' ? ' bl-collection--list' : '')}>{items.map(item => <EnvelopeCard key={item.id} item={item}/>)}</ul>
}

export function EmptyInbox({hasCases, clear}: {hasCases: boolean; clear: () => void}) {
  return <div className="bl-empty">
    <LettersStillLife empty/>
    <div><h3>{hasCases ? 'Chưa tìm thấy lá thư phù hợp.' : 'Hộp thư đang chờ những lời hồi âm.'}</h3>
      <p>{hasCases ? 'Bạn có thể thử một mã hồ sơ, chủ đề hoặc bộ lọc khác.' : 'Khi bạn gửi một tâm sự và nhận được phản hồi, những lá thư sẽ xuất hiện tại đây.'}</p>
      {hasCases ? <button type="button" className="button secondary" onClick={clear}>Xóa tìm kiếm và bộ lọc</button> : <ButtonLink to="/jars" arrow>Khám phá các lọ cảm xúc</ButtonLink>}
    </div>
  </div>
}
