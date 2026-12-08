import { useEffect, useState } from 'react'
import { ArrowRight, Clock3, HeartHandshake } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AnimatedDivider, BotanicalBranch, BotanicalDivider, Envelope, GlassJar, GrowingPlant, HeroArt, Portrait } from '../../components/Botanical'
import { ButtonLink, TextLink } from '../../components/ui'
import { ParallaxLayer, RevealImage, StaggerContainer, StaggerItem, TextReveal } from '../../components/MotionElements'
import { MagneticButton } from '../../components/MagneticButton'
import { RouteMotionLink } from '../../components/RouteMotionLink'
import { type articles, articlePath } from '../../data/articles'
import { teacherName } from '../../data/demo'
import { jars, jarPath } from '../../data/jars'
import { useSiteContent } from '../../app/siteContent'
import { PostcardViewer } from '../Postcards'
import { PublicPresence } from '../teacher-presence/TeacherPresence'
import { UrgentLink } from '../support-operations/SupportLinks'

export function HeroSection() {
  const {pages}=useSiteContent()
  const custom=pages.home
  return <section className="hero" aria-labelledby="hero-title">
    <BotanicalBranch className="hero-edge"/>
    <div className="wrap hero-grid">
      <div className="hero-content">
        <h1 id="hero-title">{custom?.title ?? <><TextReveal><span className="hero-echo-signature" role="img" aria-label="Echo"/></TextReveal><TextReveal>Bản hòa âm của{' '}</TextReveal><TextReveal><em className="hero-listen">thế giới cảm xúc<svg viewBox="0 0 304 12" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M2 9c80-8 168-8 300-6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg></em></TextReveal></>}</h1>
        <p>{custom?.description ?? 'Bạn đang mang trong mình những áp lực học đường khó nói? ECHO được xây dựng với sứ mệnh xóa bỏ khoảng cách vô hình, biến những trăn trở thầm kín thành sự kết nối và hành động thiết thực. Đến với ECHO, bạn có thể:'}</p>
        {!custom?.description && <ul className="hero-pillars">
          <li><strong>Lên tiếng &amp; Phản ánh:</strong> Tự do bày tỏ thực trạng tâm lý, những khó khăn, vướng mắc trong học tập và cuộc sống một cách ẩn danh hoặc công khai.</li>
          <li><strong>Được lắng nghe &amp; Thấu hiểu:</strong> Mọi chia sẻ không bao giờ rơi vào im lặng mà luôn nhận được sự phản hồi ấm áp, không phán xét.</li>
          <li><strong>Kết nối &amp; Đồng hành:</strong> Tìm thấy sự đồng cảm từ cộng đồng học sinh và nhận sự hỗ trợ kịp thời, đúng hướng từ đội ngũ tư vấn tâm lý học đường.</li>
        </ul>}
        <div className="actions hero-actions"><MagneticButton to="/jars">Gửi gắm tâm tư</MagneticButton><ButtonLink to="/garden" secondary>Khám phá khu vườn</ButtonLink><UrgentLink button/></div>
      </div>
      <figure className="hero-figure"><HeroArt living/></figure>
    </div>
  </section>
}

export function BotanicalQuote() {
  return <section className="botanical-quote" aria-label="Một lời nhắn từ khu vườn">
    <AnimatedDivider/>
    <blockquote data-scroll-reveal="type">“Không cần phải luôn mạnh mẽ. Đôi khi, chỉ cần thành thật với<br className="quote-break"/> cảm xúc của mình cũng đã là một điều đáng trân trọng.”</blockquote>
  </section>
}

export function BotanicalPassage({variant}: {variant: 'jars' | 'garden' | 'library'}) {
  return <div className={'story-break story-break--' + variant} aria-hidden="true">
    <AnimatedDivider mirrored={variant !== 'garden'}/>
    <ParallaxLayer className="story-edge-sprig"><BotanicalBranch/></ParallaxLayer>
  </div>
}

export function JarCollection({full = false}: {full?: boolean}) {
  return <StaggerContainer>{jars.map((jar, index) => <StaggerItem className={'jar-card tint-' + jar.color} key={jar.id}>
    <RouteMotionLink to={jarPath(jar)} warmRoute={() => { void import('../../pages/JarsPages').catch(() => {}) }}
      onPointerEnter={event => { if (event.pointerType === 'mouse') event.currentTarget.dataset.jarHover = '' }}
      onPointerLeave={event => { delete event.currentTarget.dataset.jarHover }}>
      <span className="jar-number">Lọ {String(index + 1).padStart(2, '0')}</span>
      <div className="jar-card-illustration"><GlassJar variant={jar.illustration}/></div>
      <h3>{jar.name}</h3>
      <p>{full ? jar.description : jar.summary}</p>
      <span className="jar-link">Khám phá <ArrowRight size={15}/></span>
    </RouteMotionLink>
  </StaggerItem>)}</StaggerContainer>
}

export function GardenPreview() {
  return <section id="garden-preview" tabIndex={-1} aria-labelledby="garden-preview-title" className="wrap garden-preview section-block">
    <div>
      <h2 id="garden-preview-title" data-scroll-reveal="type">Khu vườn của tôi</h2>
      <p>Chọn một hạt giống, tưới nước và ngắm cây lớn lên theo nhịp của bạn.</p>
      <ButtonLink to="/garden" arrow>Mở khu vườn</ButtonLink>
    </div>
    <div className="garden-preview-plants" data-scroll-reveal aria-hidden="true">
      <GrowingPlant stage={0}/><GrowingPlant stage={1}/><GrowingPlant stage={2}/><GrowingPlant stage={3}/>
    </div>
  </section>
}

export function TeacherProfile({showProjectLink = false}: {showProjectLink?: boolean}) {
  return <section className="wrap companion section-block" id="teachers" tabIndex={-1} aria-labelledby="companion-title">
    <RevealImage variant="arch"><Portrait/></RevealImage>
    <div><div className="eyebrow"><HeartHandshake size={17}/> {showProjectLink ? 'Về chúng mình' : 'Người đồng hành'}</div><h2 id="companion-title" data-scroll-reveal="type">{teacherName} - Cô Đinh Tú Uyên</h2><strong>Đội ngũ tư vấn tâm lý học đường</strong>
      <p>Khi bạn muốn chia sẻ, đội ngũ tư vấn luôn sẵn sàng lắng nghe và cùng bạn tìm một bước đi phù hợp. Bạn có thể bắt đầu bằng một lời nhắn hoặc chọn thời gian để trao đổi.</p>
      <PublicPresence/>
      <div className="actions"><ButtonLink to={jarPath(jars[3])} arrow>Gửi tâm sự ngay</ButtonLink><ButtonLink secondary to="/appointment">Đặt lịch trao đổi</ButtonLink></div>
      {showProjectLink && <TextLink to="/about">Xem giới thiệu dự án ECHORICAL</TextLink>}
    </div>
  </section>
}

export function SupportTimeline() {
  const steps = [['Gửi gắm cảm xúc', 'Chọn một chiếc lọ phù hợp và viết theo nhịp của bạn.'], ['Giáo viên tiếp nhận', 'Hồ sơ được chuyển trực tiếp đến phòng tư vấn tâm lý nhà trường.'], ['Nhận lời phản hồi', 'Bạn có thể đọc lời hồi âm riêng tư trong hộp thư.'], ['Tiếp tục đồng hành', 'Nhắn lại hoặc đặt lịch trao đổi trực tiếp khi bạn cần.']]
  return <section className="timeline-section section-block"><div className="wrap"><div className="section-heading centered"><BotanicalDivider/><h2 data-scroll-reveal="type">Từ sẻ chia đến thấu hiểu.</h2></div><ol className="timeline">
    {steps.map(([title, description], index) => <li key={title} data-scroll-reveal><GrowingPlant stage={index}/><h3>{title}</h3><p>{description}</p></li>)}
  </ol></div></section>
}

export function PostcardSection() {
  const {postcards} = useSiteContent()
  const [previewIndex, setPreviewIndex] = useState(() => Math.floor(Math.random() * Math.max(1, postcards.length)))
  useEffect(() => {
    if (postcards.length <= 1) return
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setPreviewIndex(prev => {
          let next = Math.floor(Math.random() * postcards.length)
          if (next === prev) next = (prev + 1) % postcards.length
          return next
        })
      }
    }, 5000)
    return () => window.clearInterval(timer)
  }, [postcards.length])
  const preview = postcards[previewIndex] ?? postcards[0]
  return <section id="postcards" tabIndex={-1} className="wrap postcard-home section-block">
    <div className="postcard-illustration" data-scroll-reveal="aside"><Envelope/><BotanicalBranch/></div>
    <div>
      <div className="eyebrow">Góc bưu thiếp · {preview?.tag}</div>
      <h2 data-scroll-reveal="type">Một lời nhắn dịu dàng.</h2>
      <p aria-live="polite">“{preview?.text}”</p>
      <PostcardViewer/>
    </div>
  </section>
}

export function ArticleCard({article, featured = false}: {article: typeof articles[number]; featured?: boolean}) {
  return <article className={'article-card' + (featured ? ' featured-article' : '')}>
    <Link to={articlePath(article.slug)} className={'article-art tint-' + article.color} data-scroll-reveal="curtain" tabIndex={-1} aria-hidden="true"><BotanicalBranch/><GrowingPlant stage={3} variant={article.plant}/></Link>
    <div className="article-copy" data-scroll-reveal="type"><div className="article-meta"><span>{article.category}</span><span><Clock3 size={14}/> {article.minutes} phút đọc</span></div>
    <h3><Link to={articlePath(article.slug)}>{article.title}</Link></h3><p>{article.description}</p><TextLink to={articlePath(article.slug)}>Đọc bài viết</TextLink></div>
  </article>
}

export function LibraryPreview() {
  const {articles}=useSiteContent()
  return <section id="library-preview" tabIndex={-1} aria-labelledby="library-preview-title" className="library-preview section-block"><div className="wrap"><div className="section-heading section-row"><div><div className="eyebrow">Thư viện</div><h2 id="library-preview-title" data-scroll-reveal="type">Đọc để hiểu mình hơn.</h2></div><TextLink to="/library">Xem thư viện</TextLink></div><div className="article-grid">{articles.slice(0, 3).map(article => <ArticleCard key={article.slug} article={article}/>)}</div></div></section>
}

export function FinalCall() {
  return <section className="final-call section-block">
    <BotanicalBranch className="final-left"/><BotanicalBranch className="final-right"/>
    <div className="wrap centered" data-scroll-reveal><BotanicalDivider/><h2>Khu vườn này luôn có chỗ cho bạn.</h2><p>Bạn có thể bắt đầu bằng một lời nhắn, một dòng nhật ký hay chỉ đơn giản là dành một chút thời gian cho chính mình.</p>
    <div className="actions"><ButtonLink to="/jars" arrow>Bắt đầu sẻ chia</ButtonLink><ButtonLink to="/garden" secondary>Khám phá khu vườn</ButtonLink></div></div>
  </section>
}
