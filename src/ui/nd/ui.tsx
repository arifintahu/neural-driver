// Shared primitives and readout panels for the Neural Driver UI.
import React from 'react'

export const MONO = "'JetBrains Mono', monospace"
export const PANEL_BG = 'rgba(15,23,42,0.62)'
export const PANEL_BORDER = '1px solid rgba(148,163,184,0.12)'
export const GLASS_BG = 'rgba(5,7,15,0.58)'
export const GLASS_BORDER = '1px solid rgba(148,163,184,0.13)'

export type Chip = { bg: string; border: string; fg: string }

/** Selected/unselected styling for the segmented controls used throughout the rail. */
export function chip(on: boolean, tone?: 'amber' | 'teal'): Chip {
  const c = tone === 'amber' ? '251,191,36' : tone === 'teal' ? '45,212,191' : '56,189,248'
  return on
    ? { bg: `rgba(${c},0.14)`, border: `rgba(${c},0.5)`, fg: tone === 'amber' ? '#fbbf24' : tone === 'teal' ? '#5eead4' : '#7dd3fc' }
    : { bg: 'rgba(148,163,184,0.05)', border: 'rgba(148,163,184,0.15)', fg: '#94a3b8' }
}

export type GradRow = { label: string; value: string; pct: string; color: string }
export type ActBar = {
  label: string; value: string; color: string
  left: string; width: string
  sigmaLeft: string; sigmaWidth: string
}
export type InBar = { label: string; pct: string; color: string }
export type Stat = { label: string; value: string; unit: string; color: string }

export function Panel({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ padding: '10px 12px 8px', borderRadius: 14, border: PANEL_BORDER, background: PANEL_BG, ...style }}>
      {children}
    </div>
  )
}

export function Label({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', ...style }}>
      {children}
    </div>
  )
}

export function Hint({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ fontSize: 10.5, color: '#64748b', lineHeight: 1.5, ...style }}>{children}</div>
}

export function Row({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', ...style }}>{children}</div>
}

export function SegButton({ label, on, tone, onClick, style }: {
  label: string; on: boolean; tone?: 'amber' | 'teal'; onClick: () => void; style?: React.CSSProperties
}) {
  const c = chip(on, tone)
  return (
    <button
      onClick={onClick}
      style={{
        height: 28, padding: '0 11px', borderRadius: 8, border: `1px solid ${c.border}`, background: c.bg, color: c.fg,
        fontFamily: MONO, fontSize: 11, fontWeight: 600, cursor: 'pointer', ...style
      }}
    >{label}</button>
  )
}

export function Slider({ label, value, min, max, step, raw, hint, onChange }: {
  label: string; value: string; min: number; max: number; step: number; raw: number; hint?: string
  onChange: (v: number) => void
}) {
  return (
    <div style={{ marginBottom: 10 }}>
      <Row style={{ marginBottom: 3 }}>
        <span style={{ fontSize: 11, color: '#cbd5e1' }}>{label}</span>
        <span style={{ fontFamily: MONO, fontSize: 11, color: '#38bdf8' }}>{value}</span>
      </Row>
      <input
        type="range" min={min} max={max} step={step} value={raw}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width: '100%', height: 13 }}
        aria-label={label}
      />
      {hint && <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>{hint}</div>}
    </div>
  )
}

export function StatTile({ stat, size }: { stat: Stat; size: 'lg' | 'md' | 'sm' }) {
  const big = size === 'lg' ? 21 : size === 'md' ? 17 : 13
  return (
    <div style={{
      flex: size === 'sm' ? 1 : undefined, minWidth: size === 'sm' ? 0 : size === 'lg' ? 96 : 88,
      padding: size === 'sm' ? '5px 7px' : size === 'lg' ? '9px 12px' : '8px 11px',
      borderRadius: size === 'sm' ? 8 : size === 'lg' ? 12 : 11,
      background: 'rgba(5,7,15,0.62)', border: '1px solid rgba(148,163,184,0.14)', backdropFilter: 'blur(10px)'
    }}>
      <div style={{
        fontSize: size === 'sm' ? 8.5 : 9.5, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.09em',
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
      }}>{stat.label}</div>
      <div style={{ fontFamily: MONO, fontSize: big, fontWeight: 500, color: stat.color, lineHeight: 1.25, marginTop: 1 }}>
        {stat.value}
        {size !== 'sm' && <span style={{ fontSize: 10, color: '#475569', marginLeft: 3 }}>{stat.unit}</span>}
      </div>
    </div>
  )
}

export function InputVector({ bars, inputSize, showLabels, barsHeight }: {
  bars: InBar[]; inputSize: number; showLabels: boolean; barsHeight?: number
}) {
  return (
    <>
      <Row style={{ marginBottom: showLabels ? 8 : 7, gap: 10, whiteSpace: 'nowrap' }}>
        <Label style={{ overflow: 'hidden', textOverflow: 'ellipsis', fontSize: showLabels ? 11 : 10 }}>Input vector</Label>
        <div style={{ fontFamily: MONO, fontSize: 9.5, color: '#475569', flexShrink: 0 }}>{inputSize} values</div>
      </Row>
      <div style={{
        flex: barsHeight ? undefined : 1, height: barsHeight, minHeight: 0,
        display: 'flex', alignItems: 'flex-end', gap: 3
      }}>
        {bars.map((b, i) => (
          <div key={i} style={{
            flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column',
            justifyContent: 'flex-end', alignItems: 'center', gap: 4
          }}>
            <div style={{ width: '100%', height: b.pct, minHeight: 2, borderRadius: '3px 3px 1px 1px', background: b.color }} />
            {showLabels && <div style={{ fontFamily: MONO, fontSize: 8, color: '#475569', whiteSpace: 'nowrap' }}>{b.label}</div>}
          </div>
        ))}
      </div>
    </>
  )
}

export function ActionSpread({ bars, showLegend }: { bars: ActBar[]; showLegend?: boolean }) {
  return (
    <>
      <Label style={{ marginBottom: 9 }}>Action &amp; policy spread</Label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {bars.map(o => (
          <div key={o.label}>
            <Row style={{ marginBottom: 3 }}>
              <span style={{ fontSize: 10.5, color: '#cbd5e1' }}>{o.label}</span>
              <span style={{ fontFamily: MONO, fontSize: 10.5, color: o.color }}>{o.value}</span>
            </Row>
            <div style={{ position: 'relative', height: 7, borderRadius: 4, background: 'rgba(2,6,23,0.65)' }}>
              <div style={{
                position: 'absolute', top: 0, bottom: 0, left: o.sigmaLeft, width: o.sigmaWidth,
                borderRadius: 4, background: 'rgba(251,191,36,0.28)'
              }} />
              <div style={{ position: 'absolute', top: 0, bottom: 0, left: o.left, width: o.width, borderRadius: 4, background: o.color }} />
            </div>
          </div>
        ))}
        {showLegend && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 1 }}>
            <span style={{ width: 10, height: 7, background: 'rgba(251,191,36,0.28)', borderRadius: 2 }} />
            <span style={{ fontSize: 10, color: '#64748b' }}>amber band = exploration range (±σ)</span>
          </div>
        )}
      </div>
    </>
  )
}

export function GradientRows({ rows, compact }: { rows: GradRow[]; compact?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 6 : 7 }}>
      {rows.map(g => (
        <div key={g.label}>
          <Row style={{ marginBottom: compact ? 2 : 3 }}>
            <span style={{
              fontSize: compact ? 9.5 : 10.5, color: compact ? '#94a3b8' : '#cbd5e1',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
            }}>{g.label}</span>
            <span style={{ fontFamily: MONO, fontSize: compact ? 9.5 : 10, color: g.color, paddingLeft: 6 }}>{g.value}</span>
          </Row>
          <div style={{ height: compact ? 5 : 6, borderRadius: 4, background: 'rgba(2,6,23,0.65)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: g.pct, background: g.color, borderRadius: 4 }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function NetLegend({ withGradient }: { withGradient?: boolean }) {
  const items: [string, string, boolean][] = [
    ['#38bdf8', 'positive weight', false],
    ['#fb7185', 'negative weight', false],
    ['#38bdf8', 'firing neuron', true],
    ...(withGradient ? [['#fbbf24', 'gradient flowing back', false] as [string, string, boolean]] : [])
  ]
  return (
    <div style={{ display: 'flex', gap: 12, flexShrink: 0, paddingBottom: 4 }}>
      {items.map(([color, label, dot]) => (
        <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={dot
            ? { width: 7, height: 7, borderRadius: '50%', background: color }
            : { width: 11, height: 2, borderRadius: 2, background: color }} />
          <span style={{ fontSize: 9.5, color: '#64748b' }}>{label}</span>
        </div>
      ))}
    </div>
  )
}
