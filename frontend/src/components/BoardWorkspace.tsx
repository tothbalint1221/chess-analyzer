import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Maximize, Minimize, PanelRight } from 'lucide-react'
import './boardWorkspace.css'

interface Props {
  name: string
  children: ReactNode
  collapsed?: boolean
  setCollapsed?: (value: boolean) => void
  disabled?: boolean
  resetPanel?: boolean
}

/** Preserve the mounted panel (including edits) while the board takes its space. */
export function BoardWorkspace({ name, children, collapsed, setCollapsed, disabled, resetPanel }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const [closed, setClosed] = useState(false)
  const [full, setFull] = useState(false)
  const hidden = !disabled && (full || (collapsed ?? closed))
  const panel = (hidden ? 'Show ' : 'Hide ') + name + ' panel'
  const screen = full ? 'Exit fullscreen' : 'Fullscreen board'

  useEffect(() => {
    if (resetPanel) setClosed(false)
  }, [resetPanel])

  useEffect(() => {
    const sync = () => setFull(!!root.current && document.fullscreenElement === root.current)
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.fullscreenElement) setFull(false)
    }
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('keydown', escape)
    }
  }, [])

  useEffect(() => {
    if (!disabled || !full) return
    if (document.fullscreenElement === root.current) void document.exitFullscreen()
    setFull(false)
  }, [disabled, full])

  async function toggleScreen() {
    if (full) {
      if (document.fullscreenElement === root.current) await document.exitFullscreen()
      setFull(false)
    } else {
      try { await root.current!.requestFullscreen() }
      catch { setFull(true) }
    }
  }

  return <div ref={root} className="board-workspace" data-solo={hidden} data-full={full}>
    {!disabled && <div className="workspace-tools">
      <button title={screen} aria-label={screen} onClick={toggleScreen}>
        {full ? <Minimize size={18}/> : <Maximize size={18}/>}
      </button>
      {!full && <button title={panel} aria-label={panel} aria-expanded={!hidden}
        onClick={() => (setCollapsed ?? setClosed)(!hidden)}><PanelRight size={19}/></button>}
    </div>}
    {children}
  </div>
}
