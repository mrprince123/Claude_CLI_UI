import type { ComponentType } from 'react'
import type { CliSession, DiscoveryItem, McpItem, McpStatus, SessionMeta, Theme } from '../types'
import { ChatsSection, CommandsSection, HistorySection, McpsSection, SkillsSection } from './sections'
import { Logo } from './Logo'
import { IconChats, IconCommands, IconHistory, IconMcps, IconSkills } from './icons'

export type NavSection = 'chats' | 'history' | 'skills' | 'mcps' | 'commands'

const TABS: { key: NavSection; Icon: ComponentType<{ size?: number }>; label: string }[] = [
  { key: 'chats', Icon: IconChats, label: 'Chats' },
  { key: 'history', Icon: IconHistory, label: 'History' },
  { key: 'skills', Icon: IconSkills, label: 'Skills' },
  { key: 'mcps', Icon: IconMcps, label: 'MCPs' },
  { key: 'commands', Icon: IconCommands, label: 'Commands' },
]

export function Sidebar(props: {
  collapsed: boolean
  onToggleCollapse: () => void
  section: NavSection
  onSection: (s: NavSection) => void
  theme: Theme
  onToggleTheme: () => void
  onOpenSettings: () => void
  onOpenPalette: () => void
  // chats
  sessions: SessionMeta[]
  activeId: string | null
  onSelect: (id: string) => void
  onNew: () => void
  onDelete: (id: string) => void
  onRename: (id: string, title: string) => void
  // discovery
  skills: DiscoveryItem[]
  commands: DiscoveryItem[]
  mcps: McpItem[]
  mcpStatus: Record<string, McpStatus>
  onUseSkill: (item: DiscoveryItem) => void
  onRunCommand: (name: string) => void
  onInsertCommand: (name: string) => void
  onToggleMcp: (name: string, enabled: boolean) => void
  onRefreshMcp: () => void
  sectionDisabled: boolean
  // cli history
  cliSessions: CliSession[]
  cliLoading: boolean
  cliBusy: boolean
  onOpenCli: (sessionId: string) => void
}) {
  const { section, collapsed } = props

  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-head">
        <div className="brand-row">
          <Logo collapsed={collapsed} />
          <button className="icon-btn collapse-btn" title={collapsed ? 'Expand' : 'Collapse'} onClick={props.onToggleCollapse}>
            {collapsed ? '»' : '«'}
          </button>
        </div>
      </div>

      <nav className="nav-rail">
        {TABS.map((t) => (
          <button
            key={t.key}
            className={`nav-tab ${section === t.key ? 'active' : ''}`}
            title={t.label}
            onClick={() => {
              if (collapsed) props.onToggleCollapse()
              props.onSection(t.key)
            }}
          >
            <span className="nav-ico"><t.Icon /></span>
            {!collapsed && <span className="nav-label">{t.label}</span>}
          </button>
        ))}
      </nav>

      {!collapsed && (
        <div className="section">
          {section === 'chats' && (
            <ChatsSection
              sessions={props.sessions}
              activeId={props.activeId}
              onSelect={props.onSelect}
              onNew={props.onNew}
              onDelete={props.onDelete}
              onRename={props.onRename}
            />
          )}
          {section === 'history' && (
            <HistorySection
              sessions={props.cliSessions}
              loading={props.cliLoading}
              busy={props.cliBusy}
              onOpen={props.onOpenCli}
            />
          )}
          {section === 'skills' && (
            <SkillsSection skills={props.skills} onUse={props.onUseSkill} disabled={props.sectionDisabled} />
          )}
          {section === 'mcps' && (
            <McpsSection
              mcps={props.mcps}
              status={props.mcpStatus}
              onToggle={props.onToggleMcp}
              onRefresh={props.onRefreshMcp}
              disabled={props.sectionDisabled}
            />
          )}
          {section === 'commands' && (
            <CommandsSection
              commands={props.commands}
              onRun={props.onRunCommand}
              onInsert={props.onInsertCommand}
              disabled={props.sectionDisabled}
            />
          )}
        </div>
      )}

      <div className="sidebar-foot">
        <button className="icon-btn" title="Command palette (Ctrl+K)" onClick={props.onOpenPalette}>⌘K</button>
        <button className="icon-btn" title="Switch theme" onClick={props.onToggleTheme}>🎨</button>
        <button className="icon-btn" title="Settings" onClick={props.onOpenSettings}>⚙</button>
      </div>
    </aside>
  )
}
