export function echoFeatures(env) {
  const enabled = flag => env[flag] === '1'
  return {
    echoIdentity:enabled('ECHO_IDENTITY_ENABLED'),
    privacyLevels:enabled('PRIVACY_LEVELS_ENABLED'),
    teacherPresence:enabled('TEACHER_PRESENCE_ENABLED'),
    moonlitSupport:enabled('MOONLIT_SUPPORT_ENABLED'),
    moonlitExercises:enabled('MOONLIT_SUPPORT_ENABLED') && enabled('MOONLIT_EXERCISES_APPROVED'),
    supportToolkit:enabled('SUPPORT_TOOLKIT_ENABLED'),
    reflectionLab:enabled('SUPPORT_TOOLKIT_ENABLED') && enabled('REFLECTION_LAB_ENABLED') && enabled('ASSESSMENT_CONTENT_APPROVED'),
    safetyCenter:enabled('SAFETY_CENTER_ENABLED') && enabled('SAFETY_WORKFLOW_APPROVED'),
    referrals:enabled('REFERRAL_ENABLED') && enabled('REFERRAL_WORKFLOW_APPROVED'),
    journey:enabled('ECHO_JOURNEY_ENABLED'),
    smartQueue:enabled('SMART_QUEUE_ENABLED'),
    urgentSupport:enabled('SMART_QUEUE_ENABLED') && enabled('URGENT_SUPPORT_ENABLED') && enabled('URGENT_WORKFLOW_APPROVED'),
    backgroundSupport:enabled('SUPPORT_BACKGROUND_NOTIFICATIONS_ENABLED'),
  }
}
