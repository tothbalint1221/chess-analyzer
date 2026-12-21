import { useEffect, useState, type ReactNode } from 'react'
import { BookOpen, Library, ChartColumn, Microscope, PanelLeft, Settings, UserRound, History, Puzzle } from 'lucide-react'
import './navigation.css'

export type Page = 'analysis' | 'games' | 'trainer' | 'repertoire' | 'stats' | 'settings' | 'puzzles'
const destinations = [
  { id: 'analysis', label: 'Analysis', icon: Microscope },
  { id: 'games', label: 'Games', icon: History },
  { id: 'trainer', label: 'Openings', icon: BookOpen },
  { id: 'repertoire', label: 'My Repertoire', icon: Library },
  { id: 'puzzles', label: 'Puzzles', icon: Puzzle },
  { id: 'stats', label: 'Stats', icon: ChartColumn },
] as const

const storageKey = 'chess-analyzer.sidebar'
const compact = '(max-width: 1039px)'

function savedSidebar() {
  try { return localStorage.getItem(storageKey) !== 'closed' }
  catch { return true }
}

interface Props {
  page: Page
  select: (page: Page) => void
  name?: string
  children: ReactNode
}

export function Navigation({ page, select, name, children }: Props) {
  const [pinned, setPinned] = useState(savedSidebar)
  const [small, setSmall] = useState(() => !!window.matchMedia?.(compact).matches)
  const [drawer, setDrawer] = useState(false)
  const open = small ? drawer : pinned

  useEffect(() => {
    const media = window.matchMedia?.(compact)
    function resize() {
      setSmall(!!media?.matches)
      setDrawer(false)
    }
    function close(event: KeyboardEvent) {
      if (event.key === 'Escape') setDrawer(false)
    }
    media?.addEventListener('change', resize)
    window.addEventListener('keydown', close)
    return () => {
      media?.removeEventListener('change', resize)
      window.removeEventListener('keydown', close)
    }
  }, [])

  function toggle() {
    if (small) setDrawer(!drawer)
    else {
      setPinned(!pinned)
      try { localStorage.setItem(storageKey, pinned ? 'closed' : 'open') }
      catch { /* Still usable without storage. */ }
    }
  }

  function go(target: Page) {
    setDrawer(false)
    select(target)
  }

  const title = open ? 'Hide sidebar' : 'Show sidebar'
  return <div className={open ? 'app-shell sidebar-open' : 'app-shell'}>
    <header className="topbar">
      <button aria-expanded={open} aria-controls="sections" title={title} aria-label={title} onClick={toggle}>
        <PanelLeft size={20}/>
      </button>
      <div className="brand">
        <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
          <path fill="currentColor" d="M5 29v-3h22v3zm2-5c0-6 10-7 11-14l-9 8-5-3 7-10V1l6 3c9 2 10 12 9 20z"/>
          <circle cx="12" cy="9" r="1.4" fill="#121619"/>
        </svg>chess-analyzer
      </div>
      <button className="settings-link" aria-label="Settings" aria-current={page === 'settings' ? 'page' : undefined}
        onClick={() => go('settings')}><Settings size={18}/><span>Settings</span></button>
      {name && <span className="profile-name" title={name}><UserRound size={17}/><span>{name}</span></span>}
    </header>
    {small && drawer && <div className="sidebar-backdrop" onClick={() => setDrawer(false)}/>}
    <nav id="sections" aria-label="Main" hidden={!open}>
      {destinations.map(({ id, icon: Icon, label }) => <button key={id}
        aria-current={page === id ? 'page' : undefined} onClick={() => go(id)}>
        <Icon size={18}/>{label}
      </button>)}
    </nav>
    <div className="page-content">{children}</div>
  </div>
}
