import type { Branch } from '../training/catalog'
import type { LineDetail } from '../api'

interface TreeProps {
  nodes: Branch[]
  selected: string
  choose: (line: LineDetail, ply: number, group?: LineDetail[]) => void
  hover: (line?: LineDetail) => void
}

export function LineTree({ nodes, selected, choose, hover }: TreeProps) {
  return <div className="line-tree">{nodes.map(node => {
    const line = node.lines[0]
    const sub = line.name.split(', ').slice(1).join(', ')
    const group = node.lines.filter(l => l.moves > node.ply)
    if (node.children.length) return <details key={line.id} open={node.lines.some(l => l.id === selected)}>
      <summary>{node.label} · {node.lines.length} lines</summary>
      {group.length > 1 && <button className="group-link" onClick={() => choose(group[0], node.ply, group)}>
        Select group ({group.length} continuations)
      </button>}
      <LineTree nodes={node.children} selected={selected} choose={choose} hover={hover}/>
    </details>
    return <button key={line.id} title={line.pgn} aria-pressed={selected === line.id}
      onMouseEnter={() => hover(line)} onMouseLeave={() => hover()}
      onClick={() => choose(line, line.variation_ply)}>
      <span>{node.label}{sub && ' · ' + sub}</span><small>{line.moves}</small>
    </button>
  })}</div>
}
