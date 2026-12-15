import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react'
import { Icon } from './icons'

export function Modal({ title, onClose, children, foot, wide }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; wide?: boolean }): JSX.Element {
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-label={title}>
        <div className="row" style={{ marginBottom: 14 }}>
          <h2 style={{ margin: 0 }} className="grow">
            {title}
          </h2>
          <button className="btn ghost icon" onClick={onClose} aria-label="닫기">
            <Icon name="close" />
          </button>
        </div>
        {children}
        {foot && <div className="modal-foot">{foot}</div>}
      </div>
    </div>
  )
}

let toastSet: ((t: string | null) => void) | null = null
export function toast(text: string): void {
  toastSet?.(text)
}
export function ToastHost(): JSX.Element | null {
  const [t, setT] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    toastSet = (x) => {
      setT(x)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setT(null), 2600)
    }
    return () => {
      toastSet = null
    }
  }, [])
  return t ? <div className="toast">{t}</div> : null
}

/** 칸을 떠날 때(또는 엔터) 저장하는 입력칸: 글자마다 기록을 만들지 않게 */
export function TextField({
  value,
  onSave,
  placeholder,
  multiline,
  className,
  type,
  autoFocus
}: {
  value: string
  onSave: (v: string) => void
  placeholder?: string
  multiline?: boolean
  className?: string
  type?: string
  autoFocus?: boolean
}): JSX.Element {
  const [v, setV] = useState(value)
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setV(value)
  }, [value])
  const commit = (): void => {
    if (v !== value) onSave(v)
  }
  const common = {
    value: v,
    placeholder,
    autoFocus,
    onFocus: () => (focused.current = true),
    onBlur: () => {
      focused.current = false
      commit()
    }
  }
  return multiline ? (
    <textarea {...common} className={className ?? 'textarea'} onChange={(e) => setV(e.target.value)} />
  ) : (
    <input
      {...common}
      type={type ?? 'text'}
      className={className ?? 'input'}
      onChange={(e) => setV(e.target.value)}
      onKeyDown={(e) => {
        if (isEnter(e)) (e.target as HTMLInputElement).blur()
      }}
    />
  )
}

export function Empty({ art, title, text, children }: { art?: string; title: string; text: string; children?: ReactNode }): JSX.Element {
  return (
    <div className="empty">
      {art && <img src={art} alt="" />}
      <b>{title}</b>
      <span>{text}</span>
      {children}
    </div>
  )
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }): JSX.Element {
  return (
    <div className="seg">
      {options.map(([k, label]) => (
        <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function Stars({ value, onChange, size = 16 }: { value: number; onChange?: (v: number) => void; size?: number }): JSX.Element {
  return (
    <span className="stars" role={onChange ? 'radiogroup' : undefined}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} className={`star${n <= value ? ' on' : ''}`} disabled={!onChange} onClick={() => onChange?.(n === value ? 0 : n)} aria-label={`${n}점`}>
          <Icon name="star" size={size} />
        </button>
      ))}
    </span>
  )
}

/**
 * 엔터 (한글 입력 중에는 아님)
 * 한글을 조합하는 중에 엔터를 누르면 keydown 이 두 번 와서 같은 일이 두 번 일어난다 → isComposing·229 는 무시
 */
export function isEnter(e: React.KeyboardEvent): boolean {
  return e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229
}
