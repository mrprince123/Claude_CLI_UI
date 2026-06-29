import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import type { Message, Part } from '../types'
import { ToolCard } from './ToolCard'

// Block code rendered with a copy button (reads the rendered text on click).
function CodeBlock({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLPreElement>(null)
  const [copied, setCopied] = useState(false)
  const copy = () => {
    const text = ref.current?.innerText ?? ''
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    })
  }
  return (
    <div className="codeblock">
      <button className="code-copy" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
      <pre ref={ref}>{children}</pre>
    </div>
  )
}

function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
        components={{ pre: CodeBlock }}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
}

function PartView({
  part,
  onApprove,
  onDeny,
}: {
  part: Part
  onApprove: (requestId?: string) => void
  onDeny: (requestId?: string) => void
}) {
  if (part.type === 'text') return <Markdown text={part.text} />
  if (part.type === 'attachment') {
    return part.is_image ? (
      <a className="msg-attach" href={part.url} target="_blank" rel="noreferrer">
        <img src={part.url} alt={part.name} />
      </a>
    ) : (
      <a className="msg-file" href={part.url} target="_blank" rel="noreferrer">📄 {part.name}</a>
    )
  }
  if (part.type === 'thinking') {
    return (
      <details className="thinking">
        <summary>Thinking</summary>
        <div className="md thinking-body">{part.text}</div>
      </details>
    )
  }
  if (part.type === 'tool_use') {
    return (
      <ToolCard
        part={part}
        onApprove={() => onApprove(part.approval?.requestId)}
        onDeny={() => onDeny(part.approval?.requestId)}
      />
    )
  }
  return null
}

function textOf(m: Message): string {
  return m.parts
    .filter((p) => p.type === 'text')
    .map((p) => (p as { text: string }).text)
    .join('\n\n')
}

function CopyMessage({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  if (!text) return null
  return (
    <button
      className="msg-copy"
      title="Copy message"
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1200)
        })
      }}
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

export function MessageList({
  messages,
  streaming,
  onApprove,
  onDeny,
  onEdit,
  onRegenerate,
}: {
  messages: Message[]
  streaming: boolean
  onApprove: (requestId?: string) => void
  onDeny: (requestId?: string) => void
  onEdit: (text: string) => void
  onRegenerate: () => void
}) {
  const endRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [atBottom, setAtBottom] = useState(true)

  useEffect(() => {
    if (atBottom) endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streaming, atBottom])

  const onScroll = () => {
    const el = scrollRef.current
    if (el) setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80)
  }

  const lastIdx = messages.length - 1

  return (
    <div className="messages-wrap">
      <div className="messages" ref={scrollRef} onScroll={onScroll}>
        {messages.map((m, idx) => {
          const isLastAssistant = m.role === 'assistant' && idx === lastIdx
          return (
            <div key={m.id} className={`msg ${m.role}`}>
              <div className="msg-body">
                {m.parts.map((p, i) => (
                  <PartView key={i} part={p} onApprove={onApprove} onDeny={onDeny} />
                ))}
                {m.role === 'assistant' &&
                  streaming &&
                  m === messages[lastIdx] &&
                  m.parts.length === 0 && <div className="typing"><span /><span /><span /></div>}
              </div>
              <div className="msg-actions">
                {m.role === 'user' && (
                  <button className="msg-act" title="Edit & resend" onClick={() => onEdit(textOf(m))}>Edit</button>
                )}
                {m.role === 'assistant' && <CopyMessage text={textOf(m)} />}
                {isLastAssistant && !streaming && m.parts.length > 0 && (
                  <button className="msg-act" onClick={onRegenerate}>↻ Regenerate</button>
                )}
              </div>
            </div>
          )
        })}
        <div ref={endRef} />
      </div>
      {!atBottom && (
        <button className="scroll-bottom" title="Scroll to bottom" onClick={() => endRef.current?.scrollIntoView({ behavior: 'smooth' })}>
          ↓
        </button>
      )}
    </div>
  )
}
