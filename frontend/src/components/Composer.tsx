import { useEffect, useRef, useState } from 'react'
import type { Attachment, DiscoveryItem, ModelInfo } from '../types'
import { ModelPicker } from './ModelPicker'

export function Composer({
  disabled,
  streaming,
  attachments,
  insert,
  commands,
  models,
  model,
  onModelChange,
  isEmptyState,
  folderLabel,
  onOpenFolder,
  onSend,
  onStop,
  onAddFiles,
  onRemoveAttachment,
}: {
  disabled?: boolean
  streaming?: boolean
  attachments: Attachment[]
  insert?: { text: string; nonce: number; replace?: boolean }
  commands: DiscoveryItem[]
  models: ModelInfo[]
  model: string
  onModelChange: (id: string) => void
  isEmptyState?: boolean
  folderLabel?: string
  onOpenFolder?: () => void
  onSend: (text: string) => void
  onStop: () => void
  onAddFiles: (files: File[]) => void
  onRemoveAttachment: (index: number) => void
}) {
  const [text, setText] = useState('')
  const [height, setHeight] = useState(isEmptyState ? 56 : 60)
  const [dragOver, setDragOver] = useState(false)
  const [slashIdx, setSlashIdx] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const lastInsert = useRef(0)

  // External insert (command insert / edit & resend / empty-state chips).
  useEffect(() => {
    if (insert && insert.nonce !== lastInsert.current) {
      lastInsert.current = insert.nonce
      if (insert.replace) setText(insert.text)
      else setText((t) => (t ? `${t} ${insert.text}` : insert.text))
      taRef.current?.focus()
    }
  }, [insert])

  // Slash-command autocomplete: active when the input is "/word" (no space yet).
  const slashQuery = text.startsWith('/') && !/\s/.test(text) ? text.slice(1).toLowerCase() : null
  const slashMatches =
    slashQuery !== null
      ? commands.filter((c) => c.name.toLowerCase().includes(slashQuery)).slice(0, 8)
      : []
  const showSlash = slashMatches.length > 0

  useEffect(() => setSlashIdx(0), [text])

  const pickSlash = (name: string) => setText(`/${name} `)

  const submit = () => {
    const t = text.trim()
    if ((!t && attachments.length === 0) || disabled) return
    onSend(t)
    setText('')
  }

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault()
    const startY = e.clientY
    const startH = height
    const move = (ev: PointerEvent) => setHeight(Math.min(460, Math.max(44, startH + (startY - ev.clientY))))
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <div
      className={`composer-wrap ${dragOver ? 'dragover' : ''} ${isEmptyState ? 'empty' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragOver(false)
        const files = Array.from(e.dataTransfer.files)
        if (files.length) onAddFiles(files)
      }}
    >
      {showSlash && (
        <div className="slash-menu">
          {slashMatches.map((c, i) => (
            <button
              key={`${c.source}/${c.name}`}
              className={`slash-item ${i === slashIdx ? 'active' : ''}`}
              onMouseEnter={() => setSlashIdx(i)}
              onClick={() => pickSlash(c.name)}
            >
              <span className="slash-name">/{c.name}</span>
              <span className="slash-desc">{c.description}</span>
            </button>
          ))}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="attach-row">
          {attachments.map((a, i) => (
            <div key={a.path} className="attach-chip">
              {a.is_image ? <img src={a.url} alt={a.name} /> : <span className="file-ico">📄</span>}
              <span className="attach-name">{a.name}</span>
              <button onClick={() => onRemoveAttachment(i)}>×</button>
            </div>
          ))}
        </div>
      )}

      <div className="composer">
        <div className="resize-handle" onPointerDown={startResize} title="Drag to resize" />

        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files || [])
            if (files.length) onAddFiles(files)
            e.target.value = ''
          }}
        />
        <textarea
          ref={taRef}
          value={text}
          style={{ height }}
          autoFocus={isEmptyState}
          placeholder={streaming ? 'Claude is working…' : 'Message Claude…  (/ for commands, Enter to send)'}
          disabled={disabled && !streaming}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const files = Array.from(e.clipboardData.files)
            if (files.length) {
              e.preventDefault()
              onAddFiles(files)
            }
          }}
          onKeyDown={(e) => {
            if (showSlash && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || (e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab')) {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setSlashIdx((i) => Math.min(i + 1, slashMatches.length - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setSlashIdx((i) => Math.max(i - 1, 0))
              } else {
                e.preventDefault()
                pickSlash(slashMatches[slashIdx].name)
              }
              return
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
        />

        <div className="composer-bottom">
          <div className="composer-left">
            <button className="composer-icon" title="Attach files/images" onClick={() => fileRef.current?.click()}>
              +
            </button>
            {isEmptyState && (
              <button className="folder-chip" title="Choose project folder" onClick={onOpenFolder}>
                <span className="folder-ico">📁</span>
                <span className="folder-name">{folderLabel || 'Pick a folder'}</span>
                <span className="folder-caret">⌄</span>
              </button>
            )}
          </div>
          <div className="composer-right">
            <ModelPicker models={models} value={model} onChange={onModelChange} disabled={streaming} />
            {streaming ? (
              <button className="stop" title="Stop" onClick={onStop}>■</button>
            ) : (
              <button
                className="send"
                disabled={disabled || (!text.trim() && attachments.length === 0)}
                onClick={submit}
              >
                ↑
              </button>
            )}
          </div>
        </div>
      </div>

      {!isEmptyState && (
        <div className="composer-disclaimer">Claude is AI and can make mistakes. Please double-check responses.</div>
      )}
    </div>
  )
}
