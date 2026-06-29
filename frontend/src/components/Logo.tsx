import { useId } from 'react'

// Sniper Code mark — an 8-point "precision spark": long crosshair arms (N/E/S/W),
// short diagonal arms, and a bright targeting core. Uses currentColor so it
// tints to each theme's accent. Drawn in a 48×48 box, centered at (24,24).
const SPARK =
  'M24 4 L26.1 18.92 L32.49 15.51 L29.08 21.9 L44 24 L29.08 26.1 L32.49 32.49 ' +
  'L26.1 29.08 L24 44 L21.9 29.08 L15.51 32.49 L18.92 26.1 L4 24 L18.92 21.9 ' +
  'L15.51 15.51 L21.9 18.92 Z'

export function SparkMark({
  size = 22,
  glow = true,
  className,
}: {
  size?: number
  glow?: boolean
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <filter id={`sg-${uid}`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="1.7" />
        </filter>
      </defs>
      {glow && <path d={SPARK} fill="currentColor" opacity="0.4" filter={`url(#sg-${uid})`} />}
      <path d={SPARK} fill="currentColor" />
      {/* luminous targeting core */}
      <circle cx="24" cy="24" r="2.7" fill="#fff" opacity="0.9" />
    </svg>
  )
}

export function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="logo">
      <SparkMark size={24} className="logo-spark" />
      {!collapsed && (
        <span className="logo-text">
          Sniper <span className="logo-accent">Code</span>
        </span>
      )}
    </div>
  )
}
