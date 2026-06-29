// Custom line-icon set for the sidebar nav rail. All share one geometric,
// stroke-based language (24-box, 2px stroke, round joins) and use currentColor
// so they tint to the active tab's accent.
import type { ReactNode } from 'react'

function Icon({ size = 19, children }: { size?: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

// Chats — speech bubble.
export function IconChats(p: { size?: number }) {
  return (
    <Icon size={p.size}>
      <path d="M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5z" />
    </Icon>
  )
}

// History — clock face.
export function IconHistory(p: { size?: number }) {
  return (
    <Icon size={p.size}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V12l3 1.8" />
    </Icon>
  )
}

// Skills — a 4-point sparkle (kin to the brand spark).
export function IconSkills(p: { size?: number }) {
  return (
    <Icon size={p.size}>
      <path d="M12 2.5 14.26 9.74 21.5 12 14.26 14.26 12 21.5 9.74 14.26 2.5 12 9.74 9.74Z" />
    </Icon>
  )
}

// MCPs — connected nodes (a protocol/network hub).
export function IconMcps(p: { size?: number }) {
  return (
    <Icon size={p.size}>
      <circle cx="18" cy="5" r="2.6" />
      <circle cx="6" cy="12" r="2.6" />
      <circle cx="18" cy="19" r="2.6" />
      <path d="M8.3 13.3 15.7 17.7" />
      <path d="M15.7 6.3 8.3 10.7" />
    </Icon>
  )
}

// Commands — terminal prompt.
export function IconCommands(p: { size?: number }) {
  return (
    <Icon size={p.size}>
      <path d="m4 7 5 5-5 5" />
      <path d="M12 17h8" />
    </Icon>
  )
}

// --- Empty-state suggestion chips ---

// Code — angle brackets.
export function IconCode(p: { size?: number }) {
  return (
    <Icon size={p.size}>
      <path d="m9 8-4 4 4 4" />
      <path d="m15 8 4 4-4 4" />
    </Icon>
  )
}

// Learn — graduation cap.
export function IconLearn(p: { size?: number }) {
  return (
    <Icon size={p.size}>
      <path d="M12 4 22 9 12 14 2 9z" />
      <path d="M6 10.8v4.4c0 1.1 2.7 2.3 6 2.3s6-1.2 6-2.3v-4.4" />
      <path d="M22 9v4.5" />
    </Icon>
  )
}

// Strategize — trending-up arrow.
export function IconStrategize(p: { size?: number }) {
  return (
    <Icon size={p.size}>
      <path d="M3 16.5 9 10.5 13 14.5 21 6.5" />
      <path d="M15 6.5h6v6" />
    </Icon>
  )
}

// Write — pencil.
export function IconWrite(p: { size?: number }) {
  return (
    <Icon size={p.size}>
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
      <path d="m14 6 4 4" />
    </Icon>
  )
}

// Life stuff — coffee cup.
export function IconLife(p: { size?: number }) {
  return (
    <Icon size={p.size}>
      <path d="M17 9h1.5a3 3 0 0 1 0 6H17" />
      <path d="M3 9h14v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z" />
      <path d="M7 3v2M11 3v2" />
    </Icon>
  )
}
