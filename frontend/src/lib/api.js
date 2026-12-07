import axios from 'axios'

const TOKEN_KEY = 'feedbackiq.token'
const USER_KEY = 'feedbackiq.user'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export const userStore = {
  get: () => {
    const raw = localStorage.getItem(USER_KEY)
    if (!raw) return null
    try {
      return JSON.parse(raw)
    } catch {
      return null
    }
  },
  set: (user) => localStorage.setItem(USER_KEY, JSON.stringify(user)),
  clear: () => localStorage.removeItem(USER_KEY),
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 30000,
})

api.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && tokenStore.get()) {
      tokenStore.clear()
      userStore.clear()
      if (!window.location.pathname.startsWith('/login')) {
        window.location.assign('/login?expired=1')
      }
    }
    return Promise.reject(error)
  },
)

export function errorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback
  if (error.code === 'ECONNABORTED') {
    return 'The request timed out. Check that the backend is running and try again.'
  }
  if (!error.response) {
    return 'Cannot reach the backend. Start the Spring Boot server on port 8080 and retry.'
  }
  const data = error.response.data
  if (typeof data === 'string' && data.trim()) return data
  if (data && typeof data.message === 'string' && data.message.trim()) return data.message
  if (data && typeof data.error === 'string' && data.error.trim()) return data.error
  return fallback
}

export function fieldErrors(error) {
  const errors = error.response?.data?.errors
  if (!errors) return {}
  if (Array.isArray(errors)) {
    return errors.reduce((acc, item) => ({ ...acc, [item.field]: item.message }), {})
  }
  return errors
}

export async function openEventStream({ onEvent, onError } = {}) {
  const { data } = await api.post('/events/ticket')
  const ticket = data?.ticket
  if (!ticket) throw new Error('SSE ticket was not issued')
  const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')
  const url = `${base}/events/stream?ticket=${encodeURIComponent(ticket)}`
  const source = new EventSource(url)
  const handler = (event) => {
    try {
      const payload = JSON.parse(event.data)
      onEvent?.(payload, event)
    } catch {
      onEvent?.(event.data, event)
    }
  }
  source.addEventListener('import.progress', handler)
  source.addEventListener('message', handler)
  source.onerror = (err) => { onError?.(err) }
  return () => { try { source.close() } catch { /* ignore close errors */ } }
}
