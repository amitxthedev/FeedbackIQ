import { api } from './api'

/**
 * Opens an authenticated SSE connection using a short-lived ticket (not the JWT).
 * The JWT is only sent to POST /events/ticket via normal Authorization header.
 */
export async function openEventStream({ onEvent, onStatus }) {
  let es = null
  let closed = false
  let retryTimer = null

  const notifyStatus = (status) => {
    try { onStatus && onStatus(status) } catch { /* ignore */ }
  }

  const connect = async () => {
    if (closed) return
    try {
      const { data } = await api.post('/events/ticket')
      if (closed) return
      const ticket = data.ticket
      if (!ticket) throw new Error('No SSE ticket')
      const base = import.meta.env.VITE_API_BASE_URL || '/api'
      es = new EventSource(`${base}/events/stream?ticket=${encodeURIComponent(ticket)}`)
      es.onopen = () => notifyStatus('connected')
      es.onerror = () => {
        notifyStatus('disconnected')
        if (es) { es.close(); es = null }
        if (!closed) {
          retryTimer = window.setTimeout(connect, 5000)
        }
      }
      const handler = (evt) => {
        try {
          const payload = JSON.parse(evt.data)
          onEvent && onEvent(payload)
        } catch {
          // ignore malformed event
        }
      }
      ;['feedback.created','feedback.analysis.started','feedback.analysis.completed','feedback.analysis.failed','analytics.updated','import.progress','ml.training.started','ml.training.completed','ml.training.failed','system.status','system.heartbeat'].forEach((name) => {
        es.addEventListener(name, handler)
      })
    } catch {
      notifyStatus('disconnected')
      if (!closed) retryTimer = window.setTimeout(connect, 5000)
    }
  }

  connect()

  return () => {
    closed = true
    if (retryTimer) window.clearTimeout(retryTimer)
    if (es) es.close()
  }
}