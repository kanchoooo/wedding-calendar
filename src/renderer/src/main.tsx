import { createRoot } from 'react-dom/client'
import './styles.css'
import { initDb } from './store/db'
import { App } from './app/App'

document.body.classList.add(window.api ? `plat-${navigator.userAgent.includes('Windows') ? 'win' : 'mac'}` : '')
initDb().then(() => createRoot(document.getElementById('root')!).render(<App />))
