import { rows } from '@shared/db'
import { addDays, fmtShort, today } from '@shared/date'
import { readJson, writeAtomic } from './files'
import type { DbStore } from './store'

/**
 * PC 알림: 일정·결제일 전날 저녁(19시 뒤)과 당일 아침(8시 뒤) 한 번씩 (기획서 3-3)
 * 알린 것은 data/alerts.json 에 남겨 두 번 울리지 않는다.
 */
interface Ev {
  id: string
  title?: string
  date?: string
}
interface Pay {
  id: string
  title?: string
  due?: string
  paid?: boolean
}

export class Alerts {
  private sent: Record<string, number>

  constructor(
    private store: DbStore,
    private notify: (title: string, body: string, route?: string) => void
  ) {
    this.sent = readJson(store.file('alerts.json'), {})
  }

  start(): void {
    setTimeout(() => this.check(), 15_000)
    setInterval(() => this.check(), 10 * 60 * 1000)
  }

  check(): void {
    if (!this.store.local.eventAlerts) return
    const now = new Date()
    const h = now.getHours()
    const d0 = today(now)
    const d1 = addDays(d0, 1)
    const items: { key: string; date: string; title: string; route: string }[] = []
    for (const e of rows<Ev>(this.store.st, 'events')) if (e.date && e.title) items.push({ key: 'e:' + e.id, date: e.date, title: e.title, route: 'calendar' })
    for (const p of rows<Pay>(this.store.st, 'expenses')) if (p.due && !p.paid && p.title) items.push({ key: 'p:' + p.id, date: p.due, title: `${p.title} 결제일`, route: 'budget' })
    let changed = false
    for (const it of items) {
      if (it.date === d1 && h >= 19 && !this.sent[`${it.key}:${d1}:eve`]) {
        this.sent[`${it.key}:${d1}:eve`] = Date.now()
        this.notify('내일 일정', `${fmtShort(it.date)} ${it.title}`, it.route)
        changed = true
      }
      if (it.date === d0 && h >= 8 && !this.sent[`${it.key}:${d0}:day`]) {
        this.sent[`${it.key}:${d0}:day`] = Date.now()
        this.notify('오늘 일정', it.title, it.route)
        changed = true
      }
    }
    if (changed) {
      const cut = Date.now() - 60 * 24 * 60 * 60 * 1000
      for (const [k, t] of Object.entries(this.sent)) if (t < cut) delete this.sent[k]
      writeAtomic(this.store.file('alerts.json'), JSON.stringify(this.sent))
    }
  }
}
