import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { api, hydrateMessages } from './api'
import type {
  Attachment, CliSession, ContextUsage, CustomTheme, DiscoveryItem, McpItem, McpStatus,
  Message, Mode, ModelInfo, Part, ServerEvent, SessionMeta, Settings, Theme,
} from './types'
import { conversationToMarkdown, downloadText } from './export'
import { SearchModal } from './components/SearchModal'
import { loadSettings, saveSettings } from './settings'
import { applyTheme, nextTheme, readThemeTokens } from './themes'
import { Sidebar, type NavSection } from './components/Sidebar'
import { NewChatDialog } from './components/NewChatDialog'
import { FolderPickerModal } from './components/FolderPickerModal'
import { SettingsDialog } from './components/SettingsDialog'
import { MessageList } from './components/MessageList'
import { Composer } from './components/Composer'
import { EmptyState } from './components/EmptyState'
import { ModeToggle } from './components/ModeToggle'
import { WorkspacePanel, type WorkspaceTab } from './components/WorkspacePanel'
import { CommandPalette, type PaletteAction } from './components/CommandPalette'
import { useSocket } from './useSocket'

function updateLastAssistant(messages: Message[], fn: (m: Message) => Message): Message[] {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant') {
      const copy = messages.slice()
      copy[i] = fn(messages[i])
      return copy
    }
  }
  return messages
}

function fmtTokens(n: number): string {
  if (!n) return '0'
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

// Last path segment, for the empty-state folder chip label.
function basename(p: string): string {
  if (!p) return ''
  const parts = p.replace(/\/+$/, '').split('/')
  return parts[parts.length - 1] || p
}

function patchTool(messages: Message[], toolUseId: string | null, patch: Partial<Extract<Part, { type: 'tool_use' }>>): Message[] {
  return updateLastAssistant(messages, (m) => ({
    ...m,
    parts: m.parts.map((p) =>
      p.type === 'tool_use' && (toolUseId == null || p.id === toolUseId) ? { ...p, ...patch } : p,
    ),
  }))
}

export default function App() {
  const [sessions, setSessions] = useState<SessionMeta[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [mode, setMode] = useState<Mode>(() => loadSettings().defaultMode)
  const [model, setModel] = useState<string>(() => loadSettings().defaultModel)
  const [streaming, setStreaming] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [models, setModels] = useState<ModelInfo[]>([{ id: '', label: 'Default (CLI setting)' }])
  const [settings, setSettings] = useState<Settings>(() => loadSettings())

  // shell state
  const [section, setSection] = useState<NavSection>('chats')
  const [collapsed, setCollapsed] = useState(false)
  const [workspaceOpen, setWorkspaceOpen] = useState(false)
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('logs')
  const [paletteOpen, setPaletteOpen] = useState(false)

  // data
  const [skills, setSkills] = useState<DiscoveryItem[]>([])
  const [commands, setCommands] = useState<DiscoveryItem[]>([])
  const [mcps, setMcps] = useState<McpItem[]>([])
  const [mcpStatus, setMcpStatus] = useState<Record<string, McpStatus>>({})
  const [contextUsage, setContextUsage] = useState<ContextUsage | null>(null)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [insert, setInsert] = useState<{ text: string; nonce: number; replace?: boolean }>({ text: '', nonce: 0 })
  const [searchOpen, setSearchOpen] = useState(false)

  // Empty-state (claude.ai-style "type to start a chat") flow.
  const [selectedCwd, setSelectedCwd] = useState<string>(() => loadSettings().lastCwd)
  const [folderPickerOpen, setFolderPickerOpen] = useState(false)
  const [pendingFirst, setPendingFirst] = useState<{ text: string; atts: Attachment[] } | null>(null)
  const justCreated = useRef<string | null>(null)
  const [cliSessions, setCliSessions] = useState<CliSession[]>([])
  const [cliLoading, setCliLoading] = useState(false)
  const [cliLoaded, setCliLoaded] = useState(false)
  const [cliBusy, setCliBusy] = useState(false)

  const activeMeta = useMemo(() => sessions.find((s) => s.id === activeId) ?? null, [sessions, activeId])

  useEffect(() => {
    applyTheme(document.documentElement, settings.theme, settings.customTheme)
    saveSettings(settings)
  }, [settings])

  // Lazily load CLI history the first time that tab is opened (208 files).
  useEffect(() => {
    if (section === 'history' && !cliLoaded) {
      setCliLoading(true)
      api
        .listCliSessions()
        .then((s) => {
          setCliSessions(s)
          setCliLoaded(true)
        })
        .catch((e) => setToast(String(e.message || e)))
        .finally(() => setCliLoading(false))
    }
  }, [section, cliLoaded])

  const refreshSessions = useCallback(() => {
    api.listSessions().then(setSessions).catch((e) => setToast(String(e.message || e)))
  }, [])

  useEffect(() => {
    refreshSessions()
    api.listModels().then(setModels).catch(() => {})
    api.listSkills().then(setSkills).catch(() => {})
    api.listCommands().then(setCommands).catch(() => {})
    api.listMcps().then(setMcps).catch(() => {})
  }, [refreshSessions])

  useEffect(() => {
    if (!activeId) {
      setMessages([])
      setContextUsage(null)
      return
    }
    // A session we just created locally already has its mode/model/empty
    // transcript set — skip the fetch so it can't race the first message.
    if (justCreated.current === activeId) {
      justCreated.current = null
      return
    }
    api
      .getSession(activeId)
      .then((s) => {
        setMode(s.mode)
        setModel(s.model || '')
        setMessages(hydrateMessages(s.messages))
        setContextUsage(null)
      })
      .catch((e) => setToast(String(e.message || e)))
  }, [activeId])

  // Default the empty-state folder to the home dir when nothing is remembered.
  useEffect(() => {
    if (!selectedCwd) api.browse('').then((l) => setSelectedCwd(l.path)).catch(() => {})
  }, [selectedCwd])

  const onEvent = useCallback(
    (e: ServerEvent) => {
      switch (e.type) {
        case 'ready':
          setMode(e.mode)
          break
        case 'turn_start':
          setStreaming(true)
          setMessages((prev) => [...prev, { id: `a${Date.now()}-${prev.length}`, role: 'assistant', parts: [] }])
          break
        case 'text':
          setMessages((prev) => updateLastAssistant(prev, (m) => ({ ...m, parts: [...m.parts, { type: 'text', text: e.text }] })))
          break
        case 'text_delta':
          setMessages((prev) =>
            updateLastAssistant(prev, (m) => {
              const parts = m.parts.slice()
              const last = parts[parts.length - 1]
              if (last && last.type === 'text') parts[parts.length - 1] = { type: 'text', text: last.text + e.text }
              else parts.push({ type: 'text', text: e.text })
              return { ...m, parts }
            }),
          )
          break
        case 'thinking':
          setMessages((prev) => updateLastAssistant(prev, (m) => ({ ...m, parts: [...m.parts, { type: 'thinking', text: e.text }] })))
          break
        case 'thinking_delta':
          setMessages((prev) =>
            updateLastAssistant(prev, (m) => {
              const parts = m.parts.slice()
              const last = parts[parts.length - 1]
              if (last && last.type === 'thinking') parts[parts.length - 1] = { type: 'thinking', text: last.text + e.text }
              else parts.push({ type: 'thinking', text: e.text })
              return { ...m, parts }
            }),
          )
          break
        case 'tool_use':
          setMessages((prev) =>
            updateLastAssistant(prev, (m) => ({
              ...m,
              parts: [...m.parts, { type: 'tool_use', id: e.id, name: e.name, input: e.input, status: 'running' }],
            })),
          )
          break
        case 'tool_input':
          setMessages((prev) => patchTool(prev, e.id, { input: e.input }))
          break
        case 'tool_result':
          setMessages((prev) =>
            patchTool(prev, e.tool_use_id, { result: e.content, isError: e.is_error, status: e.is_error ? 'error' : 'done' }),
          )
          break
        case 'permission_request':
          setMessages((prev) => patchTool(prev, e.tool_use_id, { approval: { requestId: e.request_id, pending: true } }))
          break
        case 'permission_resolved':
          setMessages((prev) => patchTool(prev, e.tool_use_id, { approval: { pending: false, approved: e.approved } }))
          break
        case 'context':
          setContextUsage(e.usage)
          break
        case 'mcp_status':
          setMcpStatus(Object.fromEntries(e.servers.map((s) => [s.name, s])))
          break
        case 'done':
          setStreaming(false)
          refreshSessions()
          break
        case 'error':
          setToast(e.message)
          setStreaming(false)
          break
      }
    },
    [refreshSessions],
  )

  const { connected, send } = useSocket(activeId, onEvent)

  const sendMessage = (text: string, atts: Attachment[] = []): boolean => {
    if (!activeId) {
      setToast('Open or start a chat first.')
      return false
    }
    if (!send({ type: 'user_message', text, attachments: atts })) {
      setToast('Not connected yet — try again in a moment.')
      return false
    }
    const parts: Part[] = []
    if (text) parts.push({ type: 'text', text })
    for (const a of atts) parts.push({ type: 'attachment', name: a.name, url: a.url, path: a.path, is_image: a.is_image })
    setMessages((prev) => [...prev, { id: `u${Date.now()}-${prev.length}`, role: 'user', parts }])
    return true
  }

  const handleSend = (text: string) => {
    if (sendMessage(text, attachments)) setAttachments([])
  }
  const handleStop = () => send({ type: 'interrupt' })

  // Empty-state send: create a session in the chosen folder, then queue the
  // typed message to fire as soon as the new session's socket connects.
  const startChat = (text: string) => {
    const cwd = selectedCwd
    if (!cwd) {
      setToast('Pick a project folder first.')
      return
    }
    const atts = attachments
    api
      .createSession(cwd, mode, model)
      .then((s) => {
        justCreated.current = s.id
        setSessions((prev) => [s, ...prev])
        setActiveId(s.id)
        setMessages([])
        setSection('chats')
        setSettings((cur) => ({ ...cur, lastCwd: cwd }))
        setPendingFirst({ text, atts })
        setAttachments([])
      })
      .catch((e) => setToast(String(e.message || e)))
  }

  useEffect(() => {
    if (!pendingFirst || !activeId || !connected) return
    const { text, atts } = pendingFirst
    if (!send({ type: 'user_message', text, attachments: atts })) return
    const parts: Part[] = []
    if (text) parts.push({ type: 'text', text })
    for (const a of atts) parts.push({ type: 'attachment', name: a.name, url: a.url, path: a.path, is_image: a.is_image })
    setMessages((prev) => [...prev, { id: `u${Date.now()}-${prev.length}`, role: 'user', parts }])
    setPendingFirst(null)
  }, [pendingFirst, activeId, connected, send])

  const onAddFiles = (files: File[]) => {
    files.forEach((f) =>
      api.upload(f).then((a) => setAttachments((prev) => [...prev, a])).catch((e) => setToast(String(e.message || e))),
    )
  }

  const regenerate = () => {
    if (streaming) return
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')
    const textPart = lastUser?.parts.find((p) => p.type === 'text') as { text: string } | undefined
    if (textPart?.text) sendMessage(textPart.text)
    else setToast('Nothing to regenerate.')
  }

  const editMessage = (text: string) => setInsert((p) => ({ text, nonce: p.nonce + 1, replace: true }))

  const exportChat = () => {
    if (!activeMeta) return
    const md = conversationToMarkdown(activeMeta, messages)
    const safe = activeMeta.title.replace(/[^\w.-]+/g, '_').slice(0, 40) || 'chat'
    downloadText(`${safe}.md`, md)
  }

  const respondApproval = (requestId: string | undefined, approved: boolean) => {
    if (!requestId) return
    send({ type: 'permission_response', request_id: requestId, approved })
    setMessages((prev) =>
      updateLastAssistant(prev, (m) => ({
        ...m,
        parts: m.parts.map((p) =>
          p.type === 'tool_use' && p.approval?.requestId === requestId ? { ...p, approval: { pending: false, approved } } : p,
        ),
      })),
    )
  }

  const changeMode = (m: Mode) => {
    setMode(m)
    send({ type: 'set_mode', mode: m })
    if (activeId) {
      setSessions((prev) => prev.map((s) => (s.id === activeId ? { ...s, mode: m } : s)))
      if (!connected) api.patchSession(activeId, { mode: m }).catch(() => {})
    }
  }

  const changeModel = (id: string) => {
    setModel(id)
    send({ type: 'set_model', model: id })
    if (activeId) {
      setSessions((prev) => prev.map((s) => (s.id === activeId ? { ...s, model: id } : s)))
      if (!connected) api.patchSession(activeId, { model: id }).catch(() => {})
    }
  }

  const createSession = (cwd: string, m: Mode, mdl: string) => {
    api
      .createSession(cwd, m, mdl)
      .then((s) => {
        justCreated.current = s.id
        setSessions((prev) => [s, ...prev])
        setActiveId(s.id)
        setMessages([])
        setMode(m)
        setModel(mdl)
        setSection('chats')
        setShowNew(false)
        setSelectedCwd(cwd)
        setSettings((cur) => ({ ...cur, lastCwd: cwd }))
      })
      .catch((e) => setToast(String(e.message || e)))
  }

  const deleteSession = (id: string) => {
    api.deleteSession(id).then(() => {
      setSessions((prev) => prev.filter((s) => s.id !== id))
      if (id === activeId) setActiveId(null)
    })
  }

  const renameSession = (id: string, title: string) => {
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, title } : s)))
    api.patchSession(id, { title }).catch((e) => setToast(String(e.message || e)))
  }

  const toggleTheme = () => setSettings((s) => ({ ...s, theme: nextTheme(s.theme) }))
  const setTheme = (t: Theme) => {
    if (t === 'custom' && !settings.customTheme) {
      // Seed the editor from whatever palette is currently applied.
      const base = settings.theme === 'light' || settings.theme === 'sand' ? 'light' : 'dark'
      const seeded = readThemeTokens(document.documentElement, base)
      setSettings((s) => ({ ...s, theme: 'custom', customTheme: s.customTheme ?? seeded }))
    } else {
      setSettings((s) => ({ ...s, theme: t }))
    }
  }
  const setCustomTheme = (ct: CustomTheme) => setSettings((s) => ({ ...s, theme: 'custom', customTheme: ct }))

  const onOpenCli = (sessionId: string) => {
    setCliBusy(true)
    api
      .openCliSession(sessionId)
      .then((s) => {
        setSessions((prev) => (prev.some((x) => x.id === s.id) ? prev.map((x) => (x.id === s.id ? s : x)) : [s, ...prev]))
        setActiveId(s.id)
        setSection('chats')
      })
      .catch((e) => setToast(String(e.message || e)))
      .finally(() => setCliBusy(false))
  }

  // discovery actions
  const onUseSkill = (item: DiscoveryItem) => sendMessage(`Use the "${item.name}" skill.`)
  const onRunCommand = (name: string) => sendMessage(`/${name}`)
  const onInsertCommand = (name: string) => setInsert((p) => ({ text: `/${name}`, nonce: p.nonce + 1 }))
  const onToggleMcp = (name: string, enabled: boolean) => {
    if (!send({ type: 'toggle_mcp', server: name, enabled })) setToast('Open a chat to manage MCP servers.')
  }
  const onRefreshMcp = () => {
    if (!send({ type: 'get_mcp_status' })) setToast('Open a chat to see MCP status.')
  }
  const refreshContext = () => {
    if (!send({ type: 'get_context' })) setToast('Open a chat to see context usage.')
  }

  // command palette
  const paletteActions: PaletteAction[] = useMemo(() => {
    const acts: PaletteAction[] = [
      { id: 'new', label: 'New chat', group: 'Action', run: () => setShowNew(true) },
      { id: 'search', label: 'Search all conversations', group: 'Action', run: () => setSearchOpen(true) },
      { id: 'export', label: 'Export chat as Markdown', group: 'Action', run: exportChat },
      { id: 'theme', label: 'Toggle theme', group: 'Action', run: toggleTheme },
      { id: 'settings', label: 'Open settings', group: 'Action', run: () => setShowSettings(true) },
      { id: 'ws', label: 'Toggle workspace panel', group: 'Action', run: () => setWorkspaceOpen((o) => !o) },
      { id: 'sb', label: 'Toggle sidebar', group: 'Action', run: () => setCollapsed((c) => !c) },
      { id: 'go-chats', label: 'Go to Chats', group: 'Navigate', run: () => setSection('chats') },
      { id: 'go-skills', label: 'Go to Skills', group: 'Navigate', run: () => setSection('skills') },
      { id: 'go-mcps', label: 'Go to MCPs', group: 'Navigate', run: () => setSection('mcps') },
      { id: 'go-commands', label: 'Go to Commands', group: 'Navigate', run: () => setSection('commands') },
    ]
    if (activeId) {
      ;(['ask', 'smart', 'yolo'] as Mode[]).forEach((m) =>
        acts.push({ id: `mode-${m}`, label: `Set mode: ${m === 'yolo' ? 'Bypass' : m}`, group: 'Mode', run: () => changeMode(m) }),
      )
    }
    commands.forEach((c) =>
      acts.push({ id: `cmd-${c.source}-${c.name}`, label: `/${c.name}`, hint: c.description, group: 'Command', run: () => onRunCommand(c.name) }),
    )
    sessions.forEach((s) =>
      acts.push({ id: `sess-${s.id}`, label: s.title, hint: s.cwd, group: 'Chat', run: () => setActiveId(s.id) }),
    )
    return acts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, commands, sessions])

  // Ctrl/Cmd+K
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setSearchOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const sidebarW = collapsed ? 60 : 280
  const gridCols = `${sidebarW}px minmax(0,1fr)` + (workspaceOpen ? ' minmax(300px, 380px)' : '')

  return (
    <div className="app" style={{ gridTemplateColumns: gridCols }}>
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        section={section}
        onSection={setSection}
        theme={settings.theme}
        onToggleTheme={toggleTheme}
        onOpenSettings={() => setShowSettings(true)}
        onOpenPalette={() => setPaletteOpen(true)}
        sessions={sessions}
        activeId={activeId}
        onSelect={setActiveId}
        onNew={() => setShowNew(true)}
        onDelete={deleteSession}
        onRename={renameSession}
        skills={skills}
        commands={commands}
        mcps={mcps}
        mcpStatus={mcpStatus}
        onUseSkill={onUseSkill}
        onRunCommand={onRunCommand}
        onInsertCommand={onInsertCommand}
        onToggleMcp={onToggleMcp}
        onRefreshMcp={onRefreshMcp}
        sectionDisabled={!activeId || !connected}
        cliSessions={cliSessions}
        cliLoading={cliLoading}
        cliBusy={cliBusy}
        onOpenCli={onOpenCli}
      />

      <main className="main">
        {activeMeta ? (
          <>
            <header className="topbar">
              <div className="topbar-info">
                <span className="topbar-title">{activeMeta.title}</span>
                <span className="topbar-cwd" title={activeMeta.cwd}>{activeMeta.cwd}</span>
              </div>
              <div className="topbar-right">
                <span className={`conn ${connected ? 'on' : 'off'}`}>{connected ? '● live' : '○ offline'}</span>
                {(activeMeta.cost_usd > 0 || activeMeta.tokens > 0) && (
                  <span className="usage-badge" title="Session usage (tokens · cost)">
                    {fmtTokens(activeMeta.tokens)} tok · ${activeMeta.cost_usd.toFixed(3)}
                  </span>
                )}
                <ModeToggle mode={mode} onChange={changeMode} />
                <button className="icon-btn" title="Search all chats (Ctrl+Shift+F)" onClick={() => setSearchOpen(true)}>🔍</button>
                <button className="icon-btn" title="Export chat as Markdown" onClick={exportChat}>⭳</button>
                <button
                  className={`icon-btn ${workspaceOpen ? 'on' : ''}`}
                  title="Toggle workspace panel"
                  onClick={() => setWorkspaceOpen((o) => !o)}
                >
                  ▦
                </button>
              </div>
            </header>

            <MessageList
              messages={messages}
              streaming={streaming}
              onApprove={(rid) => respondApproval(rid, true)}
              onDeny={(rid) => respondApproval(rid, false)}
              onEdit={editMessage}
              onRegenerate={regenerate}
            />

            <Composer
              disabled={!connected}
              streaming={streaming}
              attachments={attachments}
              insert={insert}
              commands={commands}
              models={models}
              model={model}
              onModelChange={changeModel}
              onSend={handleSend}
              onStop={handleStop}
              onAddFiles={onAddFiles}
              onRemoveAttachment={(i) => setAttachments((prev) => prev.filter((_, j) => j !== i))}
            />
          </>
        ) : (
          <EmptyState onChip={(text) => setInsert((p) => ({ text, nonce: p.nonce + 1, replace: true }))}>
            <Composer
              isEmptyState
              folderLabel={basename(selectedCwd)}
              onOpenFolder={() => setFolderPickerOpen(true)}
              streaming={false}
              attachments={attachments}
              insert={insert}
              commands={commands}
              models={models}
              model={model}
              onModelChange={changeModel}
              onSend={startChat}
              onStop={() => {}}
              onAddFiles={onAddFiles}
              onRemoveAttachment={(i) => setAttachments((prev) => prev.filter((_, j) => j !== i))}
            />
          </EmptyState>
        )}
      </main>

      {workspaceOpen && (
        <WorkspacePanel
          tab={workspaceTab}
          onTab={setWorkspaceTab}
          onClose={() => setWorkspaceOpen(false)}
          messages={messages}
          context={contextUsage}
          onRefreshContext={refreshContext}
          onCompact={() => sendMessage('/compact')}
          onClear={() => setShowNew(true)}
        />
      )}

      {showNew && (
        <NewChatDialog
          models={models}
          defaultMode={settings.defaultMode}
          defaultModel={settings.defaultModel}
          onCancel={() => setShowNew(false)}
          onCreate={createSession}
        />
      )}
      {folderPickerOpen && (
        <FolderPickerModal
          initialPath={selectedCwd}
          onClose={() => setFolderPickerOpen(false)}
          onSelect={setSelectedCwd}
        />
      )}
      {showSettings && (
        <SettingsDialog
          settings={settings}
          models={models}
          theme={settings.theme}
          onTheme={setTheme}
          customTheme={settings.customTheme}
          onCustomTheme={setCustomTheme}
          onClose={() => setShowSettings(false)}
          onSave={(s) => {
            // Theme is applied live; only persist model/mode defaults here.
            setSettings((cur) => ({ ...cur, defaultMode: s.defaultMode, defaultModel: s.defaultModel }))
            setShowSettings(false)
          }}
        />
      )}
      {paletteOpen && <CommandPalette actions={paletteActions} onClose={() => setPaletteOpen(false)} />}
      {searchOpen && (
        <SearchModal
          onClose={() => setSearchOpen(false)}
          onOpen={(id) => {
            setActiveId(id)
            setSection('chats')
          }}
        />
      )}
      {toast && (
        <div className="toast" onClick={() => setToast(null)}>{toast}</div>
      )}
    </div>
  )
}
