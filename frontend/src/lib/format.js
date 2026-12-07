export function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return new Intl.NumberFormat('en-US').format(value)
}

export function formatPercent(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `${Number(value).toFixed(digits)}%`
}

export function formatDate(value, withTime = false) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}

export function relativeTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const diff = Date.now() - date.getTime()
  const minutes = Math.round(diff / 60000)
  if (Math.abs(minutes) < 1) return 'just now'
  if (Math.abs(minutes) < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (Math.abs(days) < 30) return `${days}d ago`
  return formatDate(value)
}

const ACRONYMS = new Set(['UI', 'UX', 'ML', 'AI', 'API', 'CSV', 'ID', 'F1'])

export function titleCase(value) {
  if (!value) return '—'
  const raw = String(value).toLowerCase()
  if (raw === 'ui_ux') return 'UI/UX'
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .split(' ')
    .map((word) => (ACRONYMS.has(word.toUpperCase()) ? word.toUpperCase() : word))
    .join(' ')
}

export function truncate(value, max = 140) {
  if (!value) return ''
  return value.length > max ? `${value.slice(0, max).trimEnd()}…` : value
}

export function initials(name) {
  if (!name) return ''
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

export const sentimentTone = {
  POSITIVE: 'green',
  NEGATIVE: 'red',
  NEUTRAL: 'slate',
}

export const priorityTone = {
  URGENT: 'red',
  CRITICAL: 'red',
  HIGH: 'amber',
  MEDIUM: 'blue',
  LOW: 'green',
}

export const statusTone = {
  OPEN: 'red',
  IN_PROGRESS: 'amber',
  RESOLVED: 'green',
  CLOSED: 'slate',
  PENDING: 'amber',
  ANALYZED: 'green',
  FAILED: 'red',
  QUEUED: 'blue',
  RUNNING: 'amber',
  COMPLETED: 'green',
  PARTIAL: 'amber',
  ACTIVE: 'green',
  ARCHIVED: 'slate',
  PAUSED: 'amber',
}

export function classNames(...values) {
  return values.filter(Boolean).join(' ')
}