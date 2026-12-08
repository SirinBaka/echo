import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/lora'
import '@fontsource-variable/lora/wght-italic.css'
import '@fontsource/be-vietnam-pro/400.css'
import '@fontsource/be-vietnam-pro/500.css'
import '@fontsource/be-vietnam-pro/600.css'
import App from './app/router'
import { ThemeProvider } from './app/theme'
import { MotionProvider } from './motion/MotionProvider'
import { installMotionTokens } from './motion/tokens'
import './styles/global.css'
import './styles/home.css'
import './styles/pages.css'
import './styles/studio.css'
import './styles/scroll.css'
import './styles/story.css'
import './styles/moonlit.css'
import './styles/living-motion.css'
import './styles/jar-motion.css'
import './styles/letters.css'
import './styles/consultation.css'
import './styles/student-journey.css'
import './styles/motion.css'

installMotionTokens()

createRoot(document.getElementById('root')!).render(
  <StrictMode><MotionProvider><ThemeProvider><App/></ThemeProvider></MotionProvider></StrictMode>,
)
