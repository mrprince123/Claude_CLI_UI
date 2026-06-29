// Convert a conversation to Markdown and trigger a download.
import type { Message, SessionMeta } from './types'

export function conversationToMarkdown(session: SessionMeta, messages: Message[]): string {
  const out: string[] = [`# ${session.title}`, '', `*Folder:* \`${session.cwd}\``, '', '---', '']
  for (const m of messages) {
    out.push(`### ${m.role === 'user' ? '🧑 You' : '🤖 Claude'}`, '')
    for (const p of m.parts) {
      if (p.type === 'text') out.push(p.text, '')
      else if (p.type === 'thinking') out.push('> 💭 ' + p.text.replace(/\n/g, '\n> '), '')
      else if (p.type === 'attachment') out.push(`📎 [${p.name}](${p.url})`, '')
      else if (p.type === 'tool_use') {
        out.push(`**🔧 ${p.name}**`, '', '```json', JSON.stringify(p.input, null, 2), '```', '')
        if (p.result != null) out.push('```', String(p.result).slice(0, 4000), '```', '')
      }
    }
  }
  return out.join('\n')
}

export function downloadText(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
