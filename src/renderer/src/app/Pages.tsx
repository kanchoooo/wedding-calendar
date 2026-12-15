import type { JSX } from 'react'
import { PAGE_TITLE } from './menu'

/** 화면 고르기 (화면을 하나씩 채워 가며 여기에 잇는다) */
export function Pages({ page, rest }: { page: string; rest: string[] }): JSX.Element {
  void rest
  switch (page) {
    default:
      return (
        <div className="page">
          <div className="card pad">
            <div className="empty">
              <b>{PAGE_TITLE[page] ?? page}</b>
              <span>이 화면은 곧 채워져요.</span>
            </div>
          </div>
        </div>
      )
  }
}
