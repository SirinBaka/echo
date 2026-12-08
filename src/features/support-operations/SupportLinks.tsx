import { useEchoFeature } from '../../app/echoFeatures'
import { ButtonLink, TextLink } from '../../components/ui'

export const urgentTitle='Tôi cần hỗ trợ gấp'

export function UrgentLink({button=false}: {button?:boolean}) {
  const enabled=useEchoFeature('urgentSupport')
  if (!enabled) return null
  return button?<ButtonLink to="/urgent-support" secondary>{urgentTitle}</ButtonLink>:<TextLink to="/urgent-support">{urgentTitle}</TextLink>
}

export function JourneyLink() {
  return useEchoFeature('journey')?<TextLink to="/inbox/journey">Hồ sơ đồng hành</TextLink>:null
}
