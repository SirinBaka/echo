import { BotanicalPassage, BotanicalQuote, FinalCall, GardenPreview, HeroSection, JarCollection, LibraryPreview, PostcardSection, SupportTimeline, TeacherProfile } from '../features/home/sections'
import { TextLink } from '../components/ui'
import { ScrollReveal } from '../components/MotionElements'
import { useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { MoodCheckIn } from '../features/mood'
import { NeedGuide } from '../features/home/NeedGuide'

let hasPlayedIntro = false

export default function HomePage() {
  const {hash} = useLocation()
  const [intro] = useState(() => !hasPlayedIntro && (!hash || hash === '#home'))
  useEffect(() => {
    if (intro) hasPlayedIntro = true
  }, [intro])
  return <div id="home" tabIndex={-1} data-home-intro={intro ? '' : undefined}>
    <div className="story-chapter" data-story-chapter="home">
      <HeroSection/>
      <BotanicalQuote/>
    </div>

    <div className="story-chapter story-jars" data-story-chapter="five-jars">
      <NeedGuide/>
      <BotanicalPassage variant="jars"/>
      <section id="five-jars" tabIndex={-1} aria-labelledby="jars-home-title" className="wrap jars-home section-block">
        <ScrollReveal className="section-heading centered"><h2 id="jars-home-title">Những chiếc lọ cảm xúc</h2><p>Mỗi chiếc lọ chứa đựng một câu chuyện riêng. Hãy chọn nơi bạn cảm thấy phù hợp để bắt đầu sẻ chia.</p></ScrollReveal>
        <JarCollection/>
        <div className="jar-section-link"><TextLink to="/jars">Xem bộ sưu tập lọ cảm xúc</TextLink></div>
      </section>
      <MoodCheckIn/>
    </div>

    <div className="story-chapter story-garden" data-story-chapter="garden-preview">
      <GardenPreview/>
      <BotanicalPassage variant="garden"/>
    </div>

    <div className="story-chapter story-letters" data-story-chapter="teachers">
      <TeacherProfile showProjectLink/>
      <SupportTimeline/>
      <PostcardSection/>
    </div>

    <div className="story-chapter story-reading" data-story-chapter="library-preview">
      <BotanicalPassage variant="library"/>
      <LibraryPreview/>
      <FinalCall/>
    </div>
  </div>
}
