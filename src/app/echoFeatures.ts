import { useEffect, useState } from 'react'
import { api, liveConsultation } from './consultationApi'

export type EchoFeature = 'echoIdentity' | 'privacyLevels' | 'teacherPresence' | 'moonlitSupport'
  | 'moonlitExercises' | 'supportToolkit' | 'reflectionLab' | 'safetyCenter' | 'referrals'
  | 'journey' | 'smartQueue' | 'urgentSupport' | 'backgroundSupport'
type Features = Partial<Record<EchoFeature, boolean>>
let loaded: Features | undefined
let request: Promise<Features> | undefined

export function useEchoFeature(feature: EchoFeature) {
  return useEchoFeatureStatus(feature)==='enabled'
}

export function useEchoFeatureStatus(feature: EchoFeature) {
  const [features, setFeatures] = useState<Features|null|undefined>(loaded)
  useEffect(() => {
    if (!liveConsultation) return
    if (loaded) {setFeatures(loaded); return}
    let active = true
    request ??= api<Features>('/features').then(result => loaded = result).finally(() => {request = undefined})
    void request.then(result => {if (active) setFeatures(result)}, () => {if (active) setFeatures(null)})
    return () => {active = false}
  }, [])
  if (!liveConsultation) return 'disabled'
  if (features === undefined) return 'loading'
  if (features === null) return 'unavailable'
  return features[feature] === true ? 'enabled' : 'disabled'
}
