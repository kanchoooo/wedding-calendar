import { useSyncExternalStore } from 'react'

/** 화면 주소: 「checklist」 「checklist/항목id」 「settings/pair」 … (#뒤에 둔다) */
export type Route = string

function current(): Route {
  return decodeURIComponent(location.hash.replace(/^#/, '')) || 'home'
}

const subs = new Set<() => void>()
window.addEventListener('hashchange', () => {
  for (const fn of subs) fn()
})

export function useRoute(): [string, string[]] {
  const r = useSyncExternalStore(
    (fn) => {
      subs.add(fn)
      return () => subs.delete(fn)
    },
    current
  )
  const [page, ...rest] = r.split('/')
  return [page, rest]
}

export function go(route: Route): void {
  if (current() === route) return
  location.hash = route
  document.querySelector('.main-scroll')?.scrollTo({ top: 0 })
}
