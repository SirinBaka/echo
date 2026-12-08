import { useState } from 'react'
import { Search } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { BotanicalBranch, GrowingPlant } from '../components/Botanical'
import { Breadcrumb, EmptyState, PageHeading, TextLink } from '../components/ui'
import { articleCategories, matches } from '../data/articles'
import { ArticleCard } from '../features/home/sections'
import { useSiteContent } from '../app/siteContent'
import { NotFoundPage } from './InfoPages'

export function LibraryPage() {
  const {articles}=useSiteContent()
  const categories=[...new Set([...articleCategories,...articles.map(article=>article.category)])]
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const items = articles.filter(article => (!category || article.category === category) && matches(article.title + ' ' + article.description + ' ' + article.category, query))
  return <div className="wrap inner-page"><Breadcrumb items={[{label: 'Thư viện'}]}/><PageHeading eyebrow="Thư viện cảm xúc" title="Đọc để hiểu mình hơn." description="Một tập nhỏ những bài viết về cảm xúc, tình bạn và những ngày đi học."/>
    <div className="filter-bar"><label className="field">Tìm bài viết<span className="search-input"><Search size={18}/><input type="search" placeholder="Nhập tiêu đề hoặc chủ đề" value={query} onChange={event => setQuery(event.target.value)}/></span></label>
      <div className="field"><label htmlFor="library-category">Chủ đề</label><select id="library-category" value={category} onChange={event => setCategory(event.target.value)}><option value="">Tất cả</option>{categories.map(label => <option key={label}>{label}</option>)}</select></div>
    </div>
    {!items.length ? <EmptyState title="Không tìm thấy nội dung phù hợp."><button className="button secondary" onClick={() => {setQuery(''); setCategory('')}}>Xóa bộ lọc</button></EmptyState> :
      <>{!query && !category && <ArticleCard article={items[0]} featured/>}<div className="article-grid">{items.slice(query || category ? 0 : 1).map(article => <ArticleCard key={article.slug} article={article}/>)}</div></>}
  </div>
}

export function ArticlePage() {
  const {articles}=useSiteContent()
  const {slug} = useParams()
  const article = articles.find(item => item.slug === slug)
  if (!article) return <NotFoundPage/>
  return <article className="wrap inner-page"><Breadcrumb items={[{label: 'Thư viện', to: '/library'}, {label: article.title}]}/>
    <div className="article-hero"><PageHeading eyebrow={article.category + ' · ' + article.minutes + ' phút đọc'} title={article.title} description={article.description}/><div className={'article-art tint-' + article.color}><BotanicalBranch/><GrowingPlant stage={3} variant={article.plant}/></div></div>
    <div className="prose article-body">
      <nav className="article-toc" aria-label="Mục lục"><h2>Trong bài viết</h2>{article.sections.map(([title], i) => <Link key={title} to={'#phan-' + i}>{title}</Link>)}</nav>
      {article.sections.map(([title, content], i) => <section id={'phan-' + i} tabIndex={-1} key={title}><h2>{title}</h2>{content.split('\n\n').map((paragraph, j) => <p key={j}>{paragraph}</p>)}</section>)}
      <TextLink to="/library" back>Quay lại thư viện</TextLink>
    </div>
    <section className="related"><h2>Đọc thêm</h2><div className="article-grid">{articles.filter(item => item.slug !== slug).slice(0, 3).map(item => <ArticleCard key={item.slug} article={item}/>)}</div></section>
  </article>
}
