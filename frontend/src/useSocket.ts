import { useCallback, useEffect, useRef, useState } from 'react'
import type { ServerEvent } from './types'

// Manages one websocket for the active session, with auto-reconnect.
// onEvent is kept in a ref so updating it never tears down the connection.
export function useSocket(
  sessionId: string | null,
  onEvent: (e: ServerEvent) => void,
) {
  const [connected, setConnected] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const handlerRef = useRef(onEvent)
  const closedRef = useRef(false)

  handlerRef.current = onEvent

  useEffect(() => {
    if (!sessionId) {
      setConnected(false)
      return
    }
    closedRef.current = false
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined

    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws'
      const ws = new WebSocket(`${proto}://${location.host}/ws/${sessionId}`)
      wsRef.current = ws

      ws.onopen = () => setConnected(true)
      ws.onclose = () => {
        setConnected(false)
        if (!closedRef.current) {
          reconnectTimer = setTimeout(connect, 1000)
        }
      }
      ws.onerror = () => ws.close()
      ws.onmessage = (msg) => {
        try {
          handlerRef.current(JSON.parse(msg.data) as ServerEvent)
        } catch {
          /* ignore malformed frames */
        }
      }
    }

    connect()
    return () => {
      closedRef.current = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [sessionId])

  const send = useCallback((data: unknown) => {
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data))
      return true
    }
    return false
  }, [])

  return { connected, send }
}
