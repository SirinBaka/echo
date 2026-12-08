import { flushSync } from 'react-dom'
import { Link, useLocation, useNavigate, type LinkProps } from 'react-router-dom'

let current: {transition: ViewTransition; source: HTMLElement} | undefined

export function RouteMotionLink({to, onClick, onFocus, onPointerEnter, warmRoute, ...props}: LinkProps & {warmRoute?: () => void}) {
  const {pathname} = useLocation()
  const navigate = useNavigate()
  return <Link {...props} to={to} onFocus={event => {
    onFocus?.(event)
    warmRoute?.()
  }} onPointerEnter={event => {
    onPointerEnter?.(event)
    warmRoute?.()
  }} onClick={event => {
    onClick?.(event)
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
      (props.target && props.target !== '_self') || !document.startViewTransition ||
      document.documentElement.dataset.ambient !== 'full' || !['/', '/jars'].includes(pathname) ||
      typeof to !== 'string' || !/^\/jars\/[a-z-]+$/.test(to)) return

    const source = event.currentTarget.querySelector<HTMLElement>('.jar-card-illustration')
    const bounds = source?.getBoundingClientRect()
    if (!source || !bounds?.width || bounds.bottom <= 0 || bounds.top >= window.innerHeight) return
    event.preventDefault()
    current?.transition.skipTransition()
    current?.source.removeAttribute('data-shared-jar-source')
    const root = document.documentElement
    root.dataset.sharedJar = to.slice('/jars/'.length)
    source.dataset.sharedJarSource = ''
    const transition = document.startViewTransition(() => {
      flushSync(() => navigate(to, {replace: props.replace, state: props.state}))
    })
    current = {transition, source}
    void transition.ready.catch(() => {})
    void transition.finished.finally(() => {
      source.removeAttribute('data-shared-jar-source')
      if (current?.transition !== transition) return
      current = undefined
      delete root.dataset.sharedJar
    }).catch(() => {})
  }}/>
}
