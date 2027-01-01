import { useMemo, useRef, useState, type ReactNode, type PointerEvent } from 'react'

const INK: Record<string, string> = {
  bread: 'M4 13c0-5 4-8 9-8s9 3 9 8-4 7-9 7-9-2-9-7zM9 9l2 3M14 8l1 4M18 11l-1 3',
  milk: 'M8 21V10l3-5h5l3 5v11zM8 10h11M11 5V3h5v2',
  rice: 'M7 21c-2-5-1-9 2-13h8c3 4 4 8 2 13zM9 8l-2-3h12l-2 3M11 14l1 1M15 13l1 1M13 17l1 1',
  eggs: 'M9 20c-3 0-5-2-5-5s2-8 5-8 5 5 5 8-2 5-5 5zM16 11c3 1 5 4 5 6s-2 4-5 3',
  vegetables: 'M13 9c5-2 8 1 8 5s-3 7-8 7-8-3-8-7 3-7 8-5zM13 9c0-3 1-5 4-6M13 8c-2-2-4-2-6-1',
  tea: 'M7 8h12l-2 13H9zM8 13h10M12 5c-1-1 1-2 0-3M15 5c-1-1 1-2 0-3',
  cleaning: 'M9 21V11l3-3V5h5v3l2 3v10zM12 5l-4-1M11 14h6v4h-6z',
  other: 'M6 9h14l-1 12H7zM10 9c0-6 6-6 6 0',
}
export const Icon = ({ kind }: { kind: string }) => (
  <svg className="ico" viewBox="0 0 26 24" aria-hidden="true">
    <path d={INK[kind] ?? INK.other} />
  </svg>
)

function edge(seed: number) {
  // one ragged line, shared by the stub and the page
  let s = seed
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  return Array.from({ length: 41 }, (_, i) => [i * 2.5, 44 + r() * 11 + Math.sin(i / 5 + seed) * 5] as const)
}
/** A notebook sheet. With `tear` it can be pulled off by hand, or with its button. */
export function Sheet({
  children,
  tear,
  onTorn,
  under,
  label,
  seed = 7,
}: {
  children: ReactNode
  tear?: boolean
  onTorn?: () => void
  under?: ReactNode
  label?: string
  seed?: number
}) {
  const [p, setP] = useState(0),
    [gone, setGone] = useState(false),
    from = useRef<{ x: number; y: number } | null>(null)
  const pts = useMemo(() => edge(seed), [seed]),
    line = pts.map(([x, y]) => `${x}% ${y.toFixed(1)}px`)
  const finish = () => {
    if (gone) return
    setGone(true)
    setTimeout(() => onTorn?.(), 900)
  }
  const move = (e: PointerEvent) => {
    if (!from.current || gone) return
    const d = Math.max(0, e.clientY - from.current.y) + Math.abs(e.clientX - from.current.x) * 0.35
    setP(Math.min(1, d / 210))
    if (d > 210) {
      from.current = null
      finish()
    }
  }
  const up = () => {
    from.current = null
    if (!gone) setP(0)
  }
  const pageClip = `polygon(${line.join(',')},100% 100%,0 100%)`,
    stubClip = `polygon(0 0,100% 0,${[...line].reverse().join(',')})`
  return (
    <div className={'sheet' + (tear ? ' tears' : '') + (gone ? ' gone' : '')}>
      {tear && <div className="under">{under}</div>}
      {tear && (
        <div className="lift stubwrap">
          <div className="stub paper" style={{ clipPath: stubClip }}>
            <Holes />
          </div>
        </div>
      )}
      <div
        className="lift page"
        onPointerDown={(e) => {
          if (!tear || (e.target as HTMLElement).closest('button,input,select')) return
          from.current = { x: e.clientX, y: e.clientY }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={
          tear
            ? {
                transform: gone ? undefined : `rotate(${-p * 9}deg) translateY(${p * 26}px)`,
                transition: from.current || gone ? 'none' : undefined,
              }
            : undefined
        }
      >
        <div className="paper" style={tear ? { clipPath: pageClip } : undefined}>
          <Holes />
          {children}
        </div>
      </div>
      {tear && !gone && (
        <button className="btn tearbtn" onClick={finish}>
          {label}
        </button>
      )}
    </div>
  )
}
const Holes = () => (
  <div className="holes" aria-hidden="true">
    {Array.from({ length: 9 }, (_, i) => (
      <i key={i} />
    ))}
  </div>
)
