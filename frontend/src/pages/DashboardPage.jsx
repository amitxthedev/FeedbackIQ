import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BrainCircuit,
  CalendarDays,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Filter,
  Layers,
  Lightbulb,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Sparkles,
  ThumbsDown,
  X,
  XCircle,
} from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useProducts } from '../context/ProductContext'
import { api } from '../lib/api'
import { openEventStream } from '../lib/sse'
import {
  classNames,
  formatDate,
  formatNumber,
  formatPercent,
  priorityTone,
  relativeTime,
  sentimentTone,
  statusTone,
  titleCase,
} from '../lib/format'
import { useAsync, useDebounced } from '../lib/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

const badgeTone = {
  green: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  red: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
  amber: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  blue: 'border-sky-500/20 bg-sky-500/10 text-sky-300',
  violet: 'border-violet-500/20 bg-violet-500/10 text-violet-300',
  slate: 'border-white/10 bg-white/[0.05] text-[#B3B3B3]',
}

function Select({ className='', children, ...props }) {
  return <select className={classNames('h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring', className)} {...props}>{children}</select>
}
function StatusBadge({ tone='slate', className='', children, ...props }) {
  return <Badge variant="outline" className={classNames(badgeTone[tone] || badgeTone.slate, className)} {...props}>{children}</Badge>
}

function PageHeader({ eyebrow, title, description, actions, meta }) {
  return (
    <div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}
        {meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

function MetricStrip({ items = [], columns = 4, className = '' }) {
  const grids = { 2:'grid-cols-1 sm:grid-cols-2', 3:'grid-cols-1 sm:grid-cols-3', 4:'grid-cols-2 xl:grid-cols-4' }
  return (
    <Card className={classNames('overflow-hidden', className)}>
      <div className={classNames('grid gap-px bg-border', grids[columns] || grids[4])}>
        {items.map((item) => {
          const Icon = item.icon
          const trend = item.trend
          const good = trend === undefined || trend === null ? null : (item.invert ? trend < 0 : trend >= 0)
          return (
            <div key={item.label} className="min-w-0 bg-card px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{item.label}</p>
                {Icon && <span className="rounded-md bg-muted p-1.5 text-muted-foreground"><Icon size={13} /></span>}
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <p className="text-[22px] font-semibold leading-none tracking-tight text-foreground">{item.value}</p>
                {trend !== undefined && trend !== null && <span className={classNames('rounded-full px-2 py-0.5 text-[10px] font-semibold', good ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300')}>{trend >= 0 ? '+' : '-'}{Math.abs(trend).toFixed(1)}%</span>}
              </div>
              {item.hint && <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.hint}</p>}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

function Panel({ title, description, icon: Icon, action, children, className = '', bodyClassName = '' }) {
  return (
    <Card className={classNames('flex min-w-0 flex-col overflow-hidden', className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3 border-b px-4 py-3 space-y-0">
        <div className="flex min-w-0 items-start gap-2.5">
          {Icon && <span className="mt-0.5 shrink-0 rounded-lg border bg-muted/50 p-1.5 text-muted-foreground"><Icon size={14} /></span>}
          <div className="min-w-0">
            <CardTitle className="text-[13px] font-semibold text-foreground">{title}</CardTitle>
            {description && <CardDescription className="mt-0.5 text-[11px] leading-4">{description}</CardDescription>}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </CardHeader>
      <CardContent className={classNames('min-h-0 flex-1 p-0', bodyClassName)}>{children}</CardContent>
    </Card>
  )
}

function PanelLink({ to, children }) {
  return <Link to={to} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">{children}<ArrowUpRight size={12} /></Link>
}

function Loading({ label = 'Loading...' }) {
  return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div>
}
function ErrorState({ error, onRetry, title = 'Could not load this view' }) {
  const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
      <AlertTriangle size={22} className="text-rose-400" />
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="max-w-sm text-xs text-muted-foreground">{message}</p>
      {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  )
}
function CompactEmpty({ icon: Icon, children }) {
  return (
    <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 px-4 py-6 text-center">
      {Icon && <Icon size={18} className="text-muted-foreground/60" />}
      <p className="max-w-xs text-xs leading-5 text-muted-foreground">{children}</p>
    </div>
  )
}
function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
      <div className="rounded-2xl bg-muted p-3 text-muted-foreground">{Icon ? <Icon size={22} /> : null}</div>
      <div>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {description && <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  )
}
function Tabs({ tabs, active, onChange }) {
  return <div className="inline-flex rounded-lg border border-white/15 bg-white/[0.06] p-0.5">{tabs.map((tab) => { const value = typeof tab === 'string' ? tab : tab.value; const label = typeof tab === 'string' ? tab : tab.label; return <button key={value} type="button" onClick={() => onChange(value)} className={classNames('rounded-md px-3 py-1.5 text-xs font-medium transition-colors', active === value ? 'bg-white text-black shadow-sm' : 'bg-transparent text-[#D4D4D4] hover:bg-white/10 hover:text-white')}>{label}</button> })}</div>
}
function Pagination({ page, totalPages, onChange, totalElements }) {
  if (!totalPages) return null
  return (
    <div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
      <span>Page {page + 1} of {totalPages}{totalElements !== undefined ? ` | ${totalElements} records` : ''}</span>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => onChange(page - 1)}>Previous</Button>
        <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => onChange(page + 1)}>Next</Button>
      </div>
    </div>
  )
}

const RANGE_OPTIONS = [
  { value: 'all', label: 'All time', granularity: 'month' },
  { value: '365', label: 'Last 12 months', days: 365, granularity: 'week' },
  { value: '90', label: 'Last 90 days', days: 90, granularity: 'week' },
  { value: '30', label: 'Last 30 days', days: 30, granularity: 'day' },
]

const SENTIMENT_COLORS = { POSITIVE: '#34D399', NEUTRAL: '#A3A3A3', NEGATIVE: '#FB7185' }
const CATEGORY_OPTIONS = [
  'UI_UX',
  'PERFORMANCE',
  'PRICING',
  'AUTHENTICATION',
  'PAYMENT',
  'SECURITY',
  'BUG_REPORT',
  'CUSTOMER_SUPPORT',
  'FEATURE_REQUEST',
  'OTHER',
]
const SENTIMENT_OPTIONS = ['POSITIVE', 'NEGATIVE', 'NEUTRAL']
const SORT_OPTIONS = [
  ['newest', 'Newest first'],
  ['oldest', 'Oldest first'],
]

function buildRange(value) {
  const option = RANGE_OPTIONS.find((item) => item.value === value) || RANGE_OPTIONS[0]
  if (!option.days) return { granularity: option.granularity, params: {} }
  const to = new Date()
  const from = new Date()
  from.setDate(from.getDate() - option.days)
  from.setHours(0, 0, 0, 0)
  return {
    granularity: option.granularity,
    params: { from: from.toISOString(), to: to.toISOString() },
  }
}

function ratio(value, digits = 3) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return Number(value).toFixed(digits)
}

function hasWowData(current, previous) {
  return Number(current || 0) > 0 || Number(previous || 0) > 0
}

function Delta({ value, invert = false }) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return <span className="text-[11px] text-slate-400 dark:text-[#777]">—</span>
  }
  const number = Number(value)
  const good = invert ? number < 0 : number >= 0
  return (
    <span
      className={classNames(
        'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold',
        good
          ? 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300'
          : 'bg-rose-500/10 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300',
      )}
    >
      {number >= 0 ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
      {Math.abs(number).toFixed(1)}%
    </span>
  )
}

function ChartEmpty({ icon, children }) {
  return <CompactEmpty icon={icon}>{children}</CompactEmpty>
}

function MiniStat({ label, value, hint, tone = 'slate' }) {
  const tones = {
    green: 'text-emerald-700 dark:text-emerald-300',
    red: 'text-rose-700 dark:text-rose-300',
    amber: 'text-amber-700 dark:text-amber-300',
    blue: 'text-sky-700 dark:text-sky-300',
    violet: 'text-violet-700 dark:text-violet-300',
    slate: 'text-slate-900 dark:text-[#F5F5F5]',
  }
  return (
    <div className="min-w-0 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
      <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-[#8A8A8A]">{label}</p>
      <p className={classNames('mt-1 truncate text-lg font-semibold tracking-tight', tones[tone] || tones.slate)}>{value}</p>
      {hint && <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-[#8A8A8A]">{hint}</p>}
    </div>
  )
}

export default function DashboardPage() {
  const { activeProduct } = useProducts()
  const productId = activeProduct?.id

  const [rangeValue, setRangeValue] = useState('all')
  const range = useMemo(() => buildRange(rangeValue), [rangeValue])

  const analytics = useAsync(async () => {
    if (!productId) return null
    const [overview, trends, issues, anomalies, recent, jobs] = await Promise.all([
      api.get(`/products/${productId}/analytics/overview`, { params: range.params }),
      api.get(`/products/${productId}/analytics/trends`, {
        params: { granularity: range.granularity, ...range.params },
      }),
      api.get(`/products/${productId}/issues`),
      api.get(`/products/${productId}/analytics/anomalies`, { params: range.params }),
      api.get(`/products/${productId}/feedback/recent-negative`, { params: { limit: 6 } }),
      api.get(`/products/${productId}/analysis/jobs`, { params: { page: 0, size: 5 } }),
    ])
    return {
      overview: overview.data,
      trends: trends.data,
      issues: issues.data || [],
      anomalies: anomalies.data || [],
      recent: recent.data || [],
      jobs: jobs.data,
    }
  }, [productId, range])

  const ml = useAsync(async () => {
    const empty = Promise.resolve({ data: null })
    const [status, metrics, training, active, history, comparison] = await Promise.all([
      api.get('/ml/status'),
      api.get('/ml/metrics'),
      api.get('/ml/training/status'),
      api.get('/ml/models/active'),
      api.get('/ml/models/history', { params: { limit: 10 } }),
      productId ? api.get(`/products/${productId}/ml/comparison`) : empty,
    ])
    return {
      status: status.data,
      metrics: metrics.data,
      training: training.data,
      active: active.data,
      history: history.data,
      comparison: comparison.data,
    }
  }, [productId])

  const [query, setQuery] = useState('')
  const [tableFilters, setTableFilters] = useState({ sentiment: '', category: '', sourceType: '' })
  const [tableSort, setTableSort] = useState('newest')
  const [tablePage, setTablePage] = useState(0)
  const [showTableFilters, setShowTableFilters] = useState(false)
  const [perfTab, setPerfTab] = useState('sentiment')
  const debouncedQuery = useDebounced(query)

  const feedbackTable = useAsync(async () => {
    if (!productId) return null
    const response = await api.get(`/products/${productId}/feedback`, {
      params: {
        q: debouncedQuery || undefined,
        sentiment: tableFilters.sentiment || undefined,
        category: tableFilters.category || undefined,
        sourceType: tableFilters.sourceType || undefined,
        sort: tableSort,
        page: tablePage,
        size: 5,
      },
    })
    return response.data
  }, [productId, debouncedQuery, tableFilters.sentiment, tableFilters.category, tableFilters.sourceType, tableSort, tablePage])

  const [liveStatus, setLiveStatus] = useState('connecting')
  const reloadRef = useRef({ analytics: analytics.reload, ml: ml.reload, feedback: feedbackTable.reload })
  reloadRef.current = { analytics: analytics.reload, ml: ml.reload, feedback: feedbackTable.reload }

  useEffect(() => {
    let close = () => {}
    let timer = null
    openEventStream({
      onStatus: setLiveStatus,
      onEvent: (event) => {
        if (!event || event.type === 'system.heartbeat' || event.type === 'system.status') return
        if (event.type === 'import.progress') return
        if (event.productId && productId && Number(event.productId) !== Number(productId)) return
        window.clearTimeout(timer)
        timer = window.setTimeout(() => {
          reloadRef.current.analytics()
          reloadRef.current.ml()
          reloadRef.current.feedback()
        }, 400)
      },
    })
      .then((fn) => {
        close = fn
      })
      .catch(() => setLiveStatus('disconnected'))
    return () => {
      window.clearTimeout(timer)
      close()
    }
  }, [productId])

  const activeJob = ((analytics.data?.jobs?.content) || []).find(
    (job) => job.status === 'QUEUED' || job.status === 'RUNNING',
  )
  const activeJobId = activeJob?.id
  useEffect(() => {
    if (!activeJobId) return undefined
    const timer = window.setInterval(() => reloadRef.current.analytics(), 3000)
    return () => window.clearInterval(timer)
  }, [activeJobId])

  if (analytics.loading && !analytics.data) return <Loading label="Computing workspace analytics…" full />
  if (analytics.error) return <ErrorState error={analytics.error} onRetry={analytics.reload} />

  const overview = analytics.data?.overview
  if (!overview) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="Workspace overview"
          title="Dashboard"
          description="Create a product workspace, then collect real feedback to see live analytics here."
        />
        <Card>
          <EmptyState
            icon={MessageSquare}
            title="No product workspace yet"
            description="The dashboard shows real analytics from your feedback data. Create a product first, then submit feedback."
            action={
              <Link to="/products">
                <Button>Create a product</Button>
              </Link>
            }
          />
        </Card>
      </div>
    )
  }

  const trends = analytics.data?.trends || {}
  const trendPoints = trends.points || []
  const jobs = analytics.data?.jobs?.content || []
  const recent = analytics.data?.recent || []
  const issues = analytics.data?.issues || []
  const anomalies = analytics.data?.anomalies || []
  const sentiment = overview.sentiment || { total: 0, positive: 0, neutral: 0, negative: 0 }
  const sentimentRows = [
    { key: 'POSITIVE', name: 'Positive', value: sentiment.positive || 0, percent: sentiment.positivePercent || 0 },
    { key: 'NEUTRAL', name: 'Neutral', value: sentiment.neutral || 0, percent: sentiment.neutralPercent || 0 },
    { key: 'NEGATIVE', name: 'Negative', value: sentiment.negative || 0, percent: sentiment.negativePercent || 0 },
  ]
  const sentimentData = sentimentRows.filter((item) => item.value > 0)
  const categoryRows = (overview.topCategories || []).filter((item) => item.count > 0)
  const categoryChart = categoryRows.map((item) => ({
    ...item,
    name: item.label || titleCase(item.key),
  }))
  const sourceRows = (overview.sourceDistribution || []).filter((item) => item.count > 0)
  const sourceChart = sourceRows.map((item) => ({
    ...item,
    name: item.label || titleCase(item.key),
  }))
  const issueRows = issues.slice(0, 4)
  const anomalyRows = anomalies.slice(0, 3)
  const coverage = overview.totalFeedback
    ? Math.round((overview.analyzedFeedback / overview.totalFeedback) * 100)
    : 0
  const analysisPercent = activeJob && activeJob.totalItems > 0
    ? Math.min(100, Math.round((activeJob.processedItems / activeJob.totalItems) * 100))
    : 0
  const analysisRemaining = activeJob ? Math.max(0, activeJob.totalItems - activeJob.processedItems) : 0
  const latestJob = jobs[0]
  const wowVolume = hasWowData(overview.feedbackThisWeek, overview.feedbackPreviousWeek)
  const wowNegative = hasWowData(overview.negativeThisWeek, overview.negativePreviousWeek)
  const sourceOptions = sourceRows.map((item) => item.key)
  const activeFilterCount = Object.values(tableFilters).filter(Boolean).length

  const kpis = [
    {
      label: 'Total feedback',
      value: formatNumber(overview.totalFeedback),
      hint: `${formatNumber(overview.analyzedFeedback)} analysed · ${formatNumber(overview.pendingFeedback)} pending`,
      icon: MessageSquare,
      tone: 'brand',
      trend: wowVolume ? overview.feedbackWowChange : null,
    },
    {
      label: 'Negative sentiment',
      value: formatPercent(sentiment.negativePercent),
      hint: `${formatNumber(sentiment.negative)} of ${formatNumber(sentiment.total)} records`,
      icon: ThumbsDown,
      tone: 'red',
      trend: wowNegative ? overview.negativeWowChange : null,
      invert: true,
    },
    {
      label: 'Open issues',
      value: formatNumber(overview.openIssues),
      hint: `${formatNumber(overview.highPriorityIssues)} high priority · ${formatNumber(overview.criticalIssues)} critical`,
      icon: AlertOctagon,
      tone: 'amber',
    },
    {
      label: 'Feature requests',
      value: formatNumber(overview.featureRequestMentions),
      hint: `${formatNumber(overview.distinctFeatureRequests)} distinct requests`,
      icon: Lightbulb,
      tone: 'violet',
    },
  ]

  const mlData = ml.data
  const activeMetrics = mlData?.active?.metrics || mlData?.metrics || null
  const activeEntry = mlData?.active?.activeEntry || null
  const externalEvaluation = activeMetrics?.externalEvaluation || activeMetrics || null
  const domainEvaluation = activeMetrics?.domainEvaluation || null
  const categoryModel = activeMetrics?.categoryModel || null
  const comparison = mlData?.comparison || null
  const training = mlData?.training || null
  const historyRows = Array.isArray(mlData?.history?.history) ? mlData.history.history : []
  const latestPromotion = activeEntry?.promotion || activeMetrics?.promotion || null

  function updateTableFilter(key, value) {
    setTableFilters((current) => ({ ...current, [key]: value }))
    setTablePage(0)
  }

  function clearTableFilters() {
    setTableFilters({ sentiment: '', category: '', sourceType: '' })
    setQuery('')
    setTablePage(0)
  }

  const sentimentClasses = externalEvaluation?.perClass || activeMetrics?.perClass || []
  const sentimentMatrix = externalEvaluation?.confusionMatrix || activeMetrics?.confusionMatrix || []
  const sentimentLabels = externalEvaluation?.labels || activeMetrics?.labels || []
  const categoryClasses = categoryModel?.perClass || []
  const categoryMatrix = categoryModel?.confusionMatrix || []
  const categoryLabels = categoryModel?.labels || []

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Workspace overview"
        title={overview.productName}
        description={
          overview.demoData
            ? 'Synthetic demo feedback analysed locally. Every number is computed from labelled sample records.'
            : `Live analytics computed from ${formatNumber(overview.totalFeedback)} feedback records stored for this product.`
        }
        meta={
          <>
            {overview.demoData && (
              <StatusBadge tone="violet">
                <Sparkles size={11} /> Synthetic demo
              </StatusBadge>
            )}
            <StatusBadge tone={liveStatus === 'connected' ? 'green' : 'amber'}>
              {liveStatus === 'connected' ? 'Live' : 'Reconnecting'}
            </StatusBadge>
          </>
        }
        actions={
          <>
            <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#B3B3B3]">
              <CalendarDays size={13} className="text-slate-400 dark:text-[#777]" />
              {formatDate(overview.from)} – {formatDate(overview.to)}
            </div>
            <Select value={rangeValue} onChange={(event) => setRangeValue(event.target.value)} className="w-40">
              {RANGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
            <Button variant="secondary" size="sm" onClick={analytics.reload} loading={analytics.refreshing}>
              <RefreshCw size={14} /> Refresh
            </Button>
          </>
        }
      />

      {analytics.refreshError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200">
          Live refresh failed. Showing the last successful data. {analytics.refreshError.message}
        </div>
      )}

      {activeJob && (
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white px-5 py-4 dark:border-white/[0.08] dark:bg-[#0D0D0D]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#D4D4D4]">
                <Sparkles size={16} className="animate-pulse" />
              </span>
              <div>
                <p className="analyzing-shine text-sm font-semibold">Analysing feedback, please wait…</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#8A8A8A]">
                  {formatNumber(activeJob.processedItems)} of {formatNumber(activeJob.totalItems)} records done
                  {analysisRemaining > 0 ? ` · ${formatNumber(analysisRemaining)} remaining` : ''}
                  {activeJob.failedItems > 0 ? ` · ${formatNumber(activeJob.failedItems)} failed` : ''}
                  {' · '}{titleCase(activeJob.provider)} · updating live
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3 sm:min-w-[220px]">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.06]">
                <div
                  className="h-full rounded-full bg-slate-900 transition-[width] duration-700 ease-out dark:bg-white"
                  style={{ width: `${analysisPercent}%` }}
                />
              </div>
              <span className="w-10 text-right text-xs font-semibold tabular-nums text-slate-900 dark:text-white">{analysisPercent}%</span>
            </div>
          </div>
        </div>
      )}

      <MetricStrip items={kpis} columns={4} />

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel
          title="Feedback volume"
          description={`Total records per ${trends.granularity || 'bucket'} · ${formatDate(trends.from)} – ${formatDate(trends.to)}`}
          icon={Activity}
          className="xl:col-span-8"
          action={<StatusBadge tone="slate">{formatNumber(trends.totals?.total ?? overview.totalFeedback)} in range</StatusBadge>}
        >
          <div className="p-3">
            {trendPoints.length === 0 ? (
              <ChartEmpty icon={Activity}>No feedback volume in the selected range. Widen the date range to include historical records.</ChartEmpty>
            ) : (
              <ChartContainer config={{ total: { label: 'Feedback', color: '#E5E5E5' } }} className="h-[168px] w-full">
                <BarChart data={trendPoints} margin={{ left: 8, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} width={44} />
                  <ChartTooltip cursor={{ fill: 'rgba(148,163,184,0.10)' }} content={<ChartTooltipContent />} />
                  <Bar dataKey="total" name="Feedback" radius={[4, 4, 0, 0]} maxBarSize={32}>
                    {trendPoints.map((point) => (
                      <Cell key={point.date} fill={point.negative > point.positive ? '#FB7185' : '#D4D4D4'} />
                    ))}
                  </Bar>
                </BarChart>
              </ChartContainer>
            )}
          </div>
        </Panel>

        <Panel
          title="Sentiment distribution"
          description="Share of analysed feedback"
          icon={MessageSquare}
          className="xl:col-span-4"
          action={<StatusBadge tone="slate">{formatNumber(sentiment.total)} records</StatusBadge>}
        >
          <div className="p-3">
            {sentimentData.length === 0 ? (
              <ChartEmpty icon={MessageSquare}>No analysed feedback yet.</ChartEmpty>
            ) : (
              <div className="flex flex-col items-center gap-2.5">
                <div className="relative h-[180px] w-full max-w-[200px]">
                  <ChartContainer
                    config={{
                      POSITIVE: { label: 'Positive', color: SENTIMENT_COLORS.POSITIVE },
                      NEUTRAL: { label: 'Neutral', color: SENTIMENT_COLORS.NEUTRAL },
                      NEGATIVE: { label: 'Negative', color: SENTIMENT_COLORS.NEGATIVE },
                    }}
                    className="aspect-square h-full"
                  >
                    <PieChart>
                      <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                      <Pie data={sentimentData} dataKey="value" nameKey="name" innerRadius={46} outerRadius={66} paddingAngle={3} strokeWidth={2} stroke="hsl(var(--card))">
                        {sentimentData.map((entry) => (
                          <Cell key={entry.key} fill={SENTIMENT_COLORS[entry.key]} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ChartContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <p className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{formatNumber(sentiment.total)}</p>
                    <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500 dark:text-[#8A8A8A]">records</p>
                  </div>
                </div>
                <div className="w-full space-y-2">
                  {sentimentRows.map((item) => (
                    <div key={item.key}>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: SENTIMENT_COLORS[item.key] }} />
                        <span className="flex-1 truncate text-slate-600 dark:text-[#D4D4D4]">{item.name}</span>
                        <span className="tabular-nums text-slate-500 dark:text-[#8A8A8A]">{formatNumber(item.value)}</span>
                        <span className="w-11 text-right font-semibold tabular-nums text-slate-900 dark:text-white">{formatPercent(item.percent, 0)}</span>
                      </div>
                      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.06]">
                        <div className="h-full rounded-full" style={{ width: `${item.percent || 0}%`, backgroundColor: SENTIMENT_COLORS[item.key] }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel
          title="Sentiment trend"
          description={`Positive, neutral and negative records over time · ${trends.granularity || 'monthly'}`}
          icon={Activity}
          className="xl:col-span-7"
        >
          <div className="p-3">
            {trendPoints.length === 0 ? (
              <ChartEmpty icon={Activity}>No sentiment history in the selected range.</ChartEmpty>
            ) : (
              <ChartContainer
                config={{
                  positive: { label: 'Positive', color: SENTIMENT_COLORS.POSITIVE },
                  neutral: { label: 'Neutral', color: SENTIMENT_COLORS.NEUTRAL },
                  negative: { label: 'Negative', color: SENTIMENT_COLORS.NEGATIVE },
                }}
                className="h-[168px] w-full"
              >
                <AreaChart data={trendPoints} margin={{ left: 8, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} width={44} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Area type="monotone" dataKey="negative" name="Negative" stroke="var(--color-negative)" fill="var(--color-negative)" fillOpacity={0.10} strokeWidth={2} />
                  <Area type="monotone" dataKey="positive" name="Positive" stroke="var(--color-positive)" fill="var(--color-positive)" fillOpacity={0.10} strokeWidth={2} />
                  <Area type="monotone" dataKey="neutral" name="Neutral" stroke="var(--color-neutral)" fill="var(--color-neutral)" fillOpacity={0.06} strokeWidth={2} />
                </AreaChart>
              </ChartContainer>
            )}
          </div>
        </Panel>

        <Panel
          title="Category distribution"
          description="Analysed feedback volume by category"
          icon={Layers}
          className="xl:col-span-5"
          action={<PanelLink to={`/products/${productId}/issues`}>Categories</PanelLink>}
        >
          <div className="p-3">
            {categoryChart.length === 0 ? (
              <ChartEmpty icon={Layers}>Analyse feedback to build the category distribution.</ChartEmpty>
            ) : (
              <ChartContainer config={{ count: { label: 'Feedback', color: '#A3A3A3' } }} className="h-[168px] w-full">
                <BarChart data={categoryChart} layout="vertical" margin={{ left: 4, right: 16, top: 4, bottom: 4 }}>
                  <CartesianGrid horizontal={false} stroke="rgba(148,163,184,0.18)" />
                  <XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={104} tick={{ fontSize: 11 }} />
                  <ChartTooltip cursor={{ fill: 'rgba(148,163,184,0.10)' }} content={<ChartTooltipContent />} />
                  <Bar dataKey="count" name="Feedback" fill="var(--color-count)" radius={[0, 4, 4, 0]} barSize={15} />
                </BarChart>
              </ChartContainer>
            )}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel
          title="Category insights"
          description="Where feedback concentrates"
          icon={Layers}
          className="xl:col-span-5"
          action={<PanelLink to={`/products/${productId}/issues`}>Open categories</PanelLink>}
        >
          <div className="space-y-1.5 p-3">
            {categoryRows.length === 0 ? (
              <ChartEmpty icon={Layers}>No category insights yet.</ChartEmpty>
            ) : (
              categoryRows.slice(0, 5).map((item) => (
                <div key={item.key}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-700 dark:text-[#E5E5E5]">{item.label || titleCase(item.key)}</span>
                    <span className="shrink-0 tabular-nums text-slate-500 dark:text-[#8A8A8A]">
                      {formatNumber(item.count)} · {formatPercent(item.percent, 0)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.06]">
                    <div className="h-full rounded-full bg-slate-500 dark:bg-[#D4D4D4]" style={{ width: `${Math.max(2, item.percent)}%` }} />
                  </div>
                </div>
              ))
            )}
          </div>
        </Panel>

        <Panel
          title="Feedback sources"
          description="Where records entered the workspace"
          icon={Database}
          className="xl:col-span-3"
          action={<StatusBadge tone="slate">{formatNumber(sourceRows.length)} source{sourceRows.length === 1 ? '' : 's'}</StatusBadge>}
        >
          <div className="p-3">
            {sourceChart.length === 0 ? (
              <ChartEmpty icon={Database}>No source data yet.</ChartEmpty>
            ) : (
              <>
                <ChartContainer config={{ count: { label: 'Records', color: '#60A5FA' } }} className="h-[132px] w-full">
                  <BarChart data={sourceChart} layout="vertical" margin={{ left: 0, right: 8, top: 0, bottom: 0 }}>
                    <XAxis type="number" hide />
                    <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={82} tick={{ fontSize: 10 }} />
                    <ChartTooltip cursor={{ fill: 'rgba(148,163,184,0.10)' }} content={<ChartTooltipContent />} />
                    <Bar dataKey="count" name="Records" fill="var(--color-count)" radius={[0, 4, 4, 0]} barSize={16} />
                  </BarChart>
                </ChartContainer>
                <div className="mt-2 space-y-1.5">
                  {sourceRows.map((item) => (
                    <div key={item.key} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate text-slate-600 dark:text-[#B3B3B3]">{item.label || titleCase(item.key)}</span>
                      <span className="shrink-0 font-medium tabular-nums text-slate-900 dark:text-white">{formatPercent(item.percent, 0)}</span>
                    </div>
                  ))}
                </div>
                {sourceRows.length === 1 && (
                  <p className="mt-3 border-t border-slate-200 pt-2 text-[11px] leading-5 text-slate-500 dark:border-white/[0.08] dark:text-[#8A8A8A]">
                    All records arrived through {sourceRows[0].label || titleCase(sourceRows[0].key)}.
                  </p>
                )}
              </>
            )}
          </div>
        </Panel>

        <Panel
          title="Analysis activity"
          description="Processed and failed items per provider run"
          icon={Activity}
          className="xl:col-span-4"
          action={<StatusBadge tone={activeJob ? 'amber' : 'green'}>{activeJob ? 'Running' : 'Idle'}</StatusBadge>}
        >
          <div className="p-3">
            {jobs.length === 0 ? (
              <ChartEmpty icon={Activity}>No analysis jobs have run yet.</ChartEmpty>
            ) : (
              <>
                <ChartContainer
                  config={{
                    processed: { label: 'Processed', color: '#60A5FA' },
                    failed: { label: 'Failed', color: '#FB7185' },
                  }}
                  className="h-[132px] w-full"
                >
                  <BarChart data={jobs.slice(0, 4).map((job) => ({ ...job, name: `#${job.id}` }))} margin={{ left: 0, right: 4, top: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                    <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10 }} width={38} />
                    <ChartTooltip cursor={{ fill: 'rgba(148,163,184,0.10)' }} content={<ChartTooltipContent />} />
                    <Bar dataKey="processed" name="Processed" stackId="items" fill="var(--color-processed)" radius={[0, 0, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="failed" name="Failed" stackId="items" fill="var(--color-failed)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ChartContainer>
                <div className="mt-2 space-y-1.5">
                  {jobs.slice(0, 3).map((job) => (
                    <div key={job.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <StatusBadge tone={statusTone[job.status] || 'slate'}>{titleCase(job.status)}</StatusBadge>
                        <span className="truncate text-slate-600 dark:text-[#B3B3B3]">#{job.id} · {titleCase(job.provider)}</span>
                      </div>
                      <span className="shrink-0 tabular-nums text-slate-500 dark:text-[#8A8A8A]">
                        {formatNumber(job.processedItems)}/{formatNumber(job.totalItems)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </Panel>
      </div>

      <Panel
        title="Recent feedback"
        description="Search, filter and triage the newest records. Open any row for the full analysis."
        icon={MessageSquare}
        action={
          <PanelLink to={`/products/${productId}/feedback`}>Open feedback explorer</PanelLink>
        }
      >
        <div className="border-b border-slate-200 p-4 dark:border-white/[0.08]">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                className="pl-9"
                placeholder="Search feedback text, author, summary or topic"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setTablePage(0)
                }}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setShowTableFilters((value) => !value)}>
                <Filter size={14} /> Filters
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-slate-900 px-1.5 text-[10px] font-bold text-white dark:bg-white dark:text-black">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
              <Select value={tableSort} onChange={(event) => { setTableSort(event.target.value); setTablePage(0) }} className="w-40">
                {SORT_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </Select>
              <Button variant="secondary" size="sm" onClick={feedbackTable.reload} loading={feedbackTable.refreshing}>
                <RefreshCw size={14} />
              </Button>
            </div>
          </div>
          {showTableFilters && (
            <div className="mt-3 grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-3 dark:border-white/[0.08]">
              <Select value={tableFilters.sentiment} onChange={(event) => updateTableFilter('sentiment', event.target.value)}>
                <option value="">Any sentiment</option>
                {SENTIMENT_OPTIONS.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </Select>
              <Select value={tableFilters.category} onChange={(event) => updateTableFilter('category', event.target.value)}>
                <option value="">Any category</option>
                {CATEGORY_OPTIONS.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </Select>
              <Select value={tableFilters.sourceType} onChange={(event) => updateTableFilter('sourceType', event.target.value)}>
                <option value="">Any source</option>
                {sourceOptions.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </Select>
            </div>
          )}
          {(activeFilterCount > 0 || query) && (
            <button
              type="button"
              onClick={clearTableFilters}
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 transition-colors hover:text-slate-800 dark:text-[#8A8A8A] dark:hover:text-white"
            >
              <X size={12} /> Clear all filters
            </button>
          )}
        </div>

        {feedbackTable.loading && !feedbackTable.data ? (
          <Loading label="Loading feedback…" />
        ) : feedbackTable.error ? (
          <div className="p-3"><ErrorState error={feedbackTable.error} onRetry={feedbackTable.reload} /></div>
        ) : !feedbackTable.data?.content?.length ? (
          <EmptyState
            icon={Search}
            title="No feedback matches these filters"
            description={activeFilterCount || query ? 'Try widening the filters or clearing the search.' : 'Import feedback or add a record to populate this table.'}
            action={<Button variant="secondary" size="sm" onClick={clearTableFilters}>Clear filters</Button>}
          />
        ) : (
          <>
            <Table className="min-w-[1040px]">
              <TableHeader>
                <TableRow className="border-slate-200 hover:bg-transparent dark:border-white/[0.08]">
                  <TableHead className="w-[86px] pl-4 text-[10px] font-bold uppercase tracking-[0.1em]">ID</TableHead>
                  <TableHead className="min-w-[280px] text-[10px] font-bold uppercase tracking-[0.1em]">Feedback</TableHead>
                  <TableHead className="w-[120px] text-[10px] font-bold uppercase tracking-[0.1em]">Source</TableHead>
                  <TableHead className="w-[110px] text-[10px] font-bold uppercase tracking-[0.1em]">Sentiment</TableHead>
                  <TableHead className="w-[140px] text-[10px] font-bold uppercase tracking-[0.1em]">Category</TableHead>
                  <TableHead className="w-[104px] text-[10px] font-bold uppercase tracking-[0.1em]">Confidence</TableHead>
                  <TableHead className="w-[110px] text-[10px] font-bold uppercase tracking-[0.1em]">Analysis</TableHead>
                  <TableHead className="w-[110px] text-[10px] font-bold uppercase tracking-[0.1em]">Date</TableHead>
                  <TableHead className="w-[84px] pr-4 text-right text-[10px] font-bold uppercase tracking-[0.1em]">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {feedbackTable.data.content.map((item) => (
                  <TableRow key={item.id} className="border-slate-100 dark:border-white/[0.06]">
                    <TableCell className="pl-4">
                      <Link to={`/feedback/${item.id}`} className="font-mono text-[11px] font-semibold text-slate-600 hover:text-slate-900 dark:text-[#B3B3B3] dark:hover:text-white">
                        #{item.id}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link to={`/feedback/${item.id}`} className="block min-w-0">
                        <p className="truncate text-xs font-medium text-slate-800 dark:text-[#EAEAEA]" title={item.originalText}>
                          {item.originalText}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-slate-500 dark:text-[#777]">
                          {item.authorName || 'Anonymous'}{item.rating ? ` · ${item.rating}★` : ''}{item.topic ? ` · ${item.topic}` : ''}
                        </p>
                      </Link>
                    </TableCell>
                    <TableCell className="text-[11px] text-slate-600 dark:text-[#B3B3B3]">{titleCase(item.source)}</TableCell>
                    <TableCell>
                      {item.sentiment ? (
                        <StatusBadge tone={sentimentTone[item.sentiment] || 'slate'}>{titleCase(item.sentiment)}</StatusBadge>
                      ) : (
                        <StatusBadge tone="amber">Pending</StatusBadge>
                      )}
                    </TableCell>
                    <TableCell>
                      <p className="truncate text-[11px] text-slate-600 dark:text-[#B3B3B3]">{item.category ? titleCase(item.category) : '—'}</p>
                    </TableCell>
                    <TableCell className="text-[11px] tabular-nums text-slate-600 dark:text-[#B3B3B3]">
                      {item.analysisConfidence === null || item.analysisConfidence === undefined
                        ? '—'
                        : formatPercent(item.analysisConfidence * 100, 0)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge tone={statusTone[item.status] || 'slate'}>{titleCase(item.status)}</StatusBadge>
                    </TableCell>
                    <TableCell className="text-[11px] text-slate-500 dark:text-[#8A8A8A]" title={formatDate(item.submittedAt, true)}>
                      {formatDate(item.submittedAt)}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <Link
                        to={`/feedback/${item.id}`}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#B3B3B3] dark:hover:bg-white/[0.06] dark:hover:text-white"
                      >
                        View <ExternalLink size={11} />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              page={feedbackTable.data.page || 0}
              totalPages={feedbackTable.data.totalPages || 0}
              totalElements={feedbackTable.data.totalElements}
              onChange={setTablePage}
            />
          </>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel
          title="Priority issues"
          description="Transparent weighted score from recurring feedback"
          icon={AlertOctagon}
          className="xl:col-span-7"
          action={<PanelLink to={`/products/${productId}/issues`}>All issues</PanelLink>}
        >
          <div className="p-3">
            {issueRows.length === 0 ? (
              <ChartEmpty icon={AlertOctagon}>No recurring issues detected yet.</ChartEmpty>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {issueRows.map((issue) => (
                  <div key={issue.id} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-xs font-semibold text-slate-800 dark:text-[#F0F0F0]">{issue.title}</p>
                        <StatusBadge tone={priorityTone[issue.priority] || 'slate'}>{titleCase(issue.priority)}</StatusBadge>
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-[#8A8A8A]">
                        {titleCase(issue.category)} · {formatNumber(issue.feedbackCount)} mentions · {formatPercent(issue.negativePercent, 0)} negative · last seen {relativeTime(issue.lastSeenAt)}
                      </p>
                    </div>
                    <div className="w-14 shrink-0 text-right">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{Number(issue.priorityScore || 0).toFixed(1)}</p>
                      <p className="text-[9px] font-medium uppercase tracking-wide text-slate-400 dark:text-[#777]">score</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>

        <Panel
          title="Signal changes"
          description="This week versus last week, plus detected anomalies"
          icon={AlertTriangle}
          className="xl:col-span-5"
          action={<PanelLink to={`/products/${productId}/analytics`}>Trends</PanelLink>}
        >
          <div className="p-3">
            {!wowVolume && !wowNegative ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-5 text-slate-500 dark:border-white/[0.06] dark:bg-white/[0.02] dark:text-[#8A8A8A]">
                No feedback arrived in the current or previous 7-day window, so week-over-week change is not shown.
              </p>
            ) : (
              <div className="space-y-2">
                {(overview.wowMetrics || []).map((metric) => (
                  <div key={metric.key} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-700 dark:text-[#EAEAEA]">{metric.label}</p>
                      <p className="mt-0.5 text-[10px] text-slate-500 dark:text-[#8A8A8A]">
                        {formatNumber(metric.current)} this week · {formatNumber(metric.previous)} last week
                      </p>
                    </div>
                    <Delta value={metric.percentChange} invert={metric.key === 'negative'} />
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 border-t border-slate-200 pt-2.5 dark:border-white/[0.08]">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-[#8A8A8A]">Active anomalies</p>
                <StatusBadge tone={anomalyRows.length ? 'amber' : 'green'}>{formatNumber(anomalies.length)}</StatusBadge>
              </div>
              {anomalyRows.length === 0 ? (
                <p className="mt-2 text-[11px] text-slate-500 dark:text-[#8A8A8A]">No unusual negative-feedback spikes detected.</p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {anomalyRows.map((anomaly) => (
                    <div key={anomaly.id} className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 dark:border-white/[0.06] dark:bg-white/[0.02]">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[11px] font-semibold text-slate-700 dark:text-[#E5E5E5]">{anomaly.title}</p>
                        <StatusBadge tone={anomaly.severity === 'CRITICAL' ? 'red' : 'amber'}>{titleCase(anomaly.severity)}</StatusBadge>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-slate-500 dark:text-[#8A8A8A]">{anomaly.description}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Panel
          title="AI analysis activity"
          description="Recent provider runs and the records they produced"
          icon={Sparkles}
          className="xl:col-span-5"
          action={<StatusBadge tone={activeJob ? 'amber' : 'green'}>{activeJob ? 'Processing' : 'Idle'}</StatusBadge>}
        >
          <div className="p-3">
            {latestJob ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={statusTone[latestJob.status] || 'slate'}>{titleCase(latestJob.status)}</StatusBadge>
                  <StatusBadge tone="blue">{titleCase(latestJob.provider)}</StatusBadge>
                  <span className="text-[10px] text-slate-500 dark:text-[#8A8A8A]">
                    {formatNumber(latestJob.processedItems)}/{formatNumber(latestJob.totalItems)} · {relativeTime(latestJob.startedAt || latestJob.createdAt)}
                  </span>
                </div>
                {activeJob && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.06]">
                    <div className="h-full rounded-full bg-slate-900 dark:bg-white" style={{ width: `${analysisPercent}%` }} />
                  </div>
                )}
                {latestJob.failedItems > 0 && (
                  <p className="mt-1 text-[10px] text-rose-600 dark:text-rose-300">{formatNumber(latestJob.failedItems)} items failed</p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-[#8A8A8A]">No analysis jobs have run for this workspace.</p>
            )}

            <div className="mt-2 space-y-1">
              {recent.length === 0 ? (
                <ChartEmpty icon={Sparkles}>No recently analysed feedback yet.</ChartEmpty>
              ) : (
                recent.slice(0, 4).map((item) => (
                  <Link
                    key={item.id}
                    to={`/feedback/${item.id}`}
                    className="block rounded-lg px-2 py-2 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  >
                    <p className="truncate text-[11px] font-medium text-slate-700 dark:text-[#E5E5E5]">{item.originalText}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <StatusBadge tone={sentimentTone[item.sentiment] || 'slate'}>{titleCase(item.sentiment)}</StatusBadge>
                      <StatusBadge tone="slate">{item.category ? titleCase(item.category) : 'Uncategorised'}</StatusBadge>
                      <span className="text-[10px] text-slate-500 dark:text-[#8A8A8A]">
                        {item.analysisProvider ? titleCase(item.analysisProvider) : 'Provider unavailable'} · {relativeTime(item.analyzedAt)}
                      </span>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </Panel>

        <Panel
          title="ML model overview"
          description="Champion version, retraining state and evaluation provenance"
          icon={BrainCircuit}
          className="xl:col-span-7"
          action={<PanelLink to="/ml">Open evaluation</PanelLink>}
        >
          {ml.loading && !mlData ? (
            <Loading label="Loading model telemetry…" />
          ) : ml.error ? (
            <div className="p-3"><ErrorState error={ml.error} onRetry={ml.reload} title="Could not load model telemetry" /></div>
          ) : !mlData ? (
            <ChartEmpty icon={BrainCircuit}>Model telemetry is unavailable.</ChartEmpty>
          ) : (
            <div className="space-y-3 p-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <MiniStat
                  label="Active version"
                  value={activeEntry?.version || mlData.active?.activeVersion || '—'}
                  hint={activeEntry?.status ? titleCase(activeEntry.status) : 'registry'}
                  tone="green"
                />
                <MiniStat
                  label="Sentiment model"
                  value={activeMetrics?.model || mlData.status?.model || '—'}
                  hint={mlData.status?.reachable ? 'Service reachable' : 'Service offline'}
                  tone={mlData.status?.reachable ? 'blue' : 'red'}
                />
                <MiniStat
                  label="Category classifier"
                  value={activeMetrics?.categoryClassifierVersion || '—'}
                  hint={categoryModel ? `accuracy ${formatPercent((categoryModel.accuracy || 0) * 100)}` : 'not reported'}
                  tone="violet"
                />
                <MiniStat
                  label="Retraining"
                  value={titleCase(training?.status || 'Unavailable')}
                  hint={training?.enabled === false ? 'Disabled' : 'Enabled'}
                  tone={training?.status === 'TRAINING' ? 'amber' : 'slate'}
                />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3 dark:border-sky-400/20 dark:bg-sky-400/[0.06]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-sky-700 dark:text-sky-300">External sentiment test</p>
                    <StatusBadge tone="blue">{formatNumber(externalEvaluation?.support || activeMetrics?.support)} rows</StatusBadge>
                  </div>
                  <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                    {formatPercent((externalEvaluation?.accuracy ?? activeMetrics?.accuracy ?? 0) * 100)}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    accuracy · macro F1 {ratio(externalEvaluation?.macroF1 ?? activeMetrics?.macroF1)} · P {ratio(externalEvaluation?.macroPrecision ?? activeMetrics?.macroPrecision)} · R {ratio(externalEvaluation?.macroRecall ?? activeMetrics?.macroRecall)}
                  </p>
                  <p className="mt-1 text-[10px] leading-4 text-slate-500 dark:text-[#8A8A8A]">
                    {externalEvaluation?.datasetId || 'external dataset'} · labels are external human annotations, not FeedbackIQ-adjudicated.
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-400/20 dark:bg-amber-400/[0.06]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-amber-700 dark:text-amber-300">FeedbackIQ teacher holdout</p>
                    <StatusBadge tone="amber">{formatNumber(domainEvaluation?.size)} rows</StatusBadge>
                  </div>
                  {domainEvaluation ? (
                    <>
                      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                        {ratio(domainEvaluation.champion?.macroF1)}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        champion macro F1 · accuracy {formatPercent((domainEvaluation.champion?.accuracy || 0) * 100)} · challenger {ratio(domainEvaluation.challenger?.macroF1)}
                      </p>
                      <p className="mt-1 text-[10px] leading-4 text-slate-500 dark:text-[#8A8A8A]">
                        Gemini teacher labels, not human-adjudicated. Delta {domainEvaluation.sentimentMacroF1Delta >= 0 ? '+' : ''}{ratio(domainEvaluation.sentimentMacroF1Delta, 4)}.
                      </p>
                    </>
                  ) : (
                    <p className="mt-3 text-[11px] leading-5 text-slate-500 dark:text-[#8A8A8A]">No FeedbackIQ-domain evaluation is attached to this version.</p>
                  )}
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-white/[0.07] dark:bg-white/[0.02]">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-[#8A8A8A]">Gemini teacher-label agreement</p>
                  {comparison && comparison.feedbackCompared > 0 ? (
                    <>
                      <p className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-white">{formatPercent(comparison.sentimentAgreementPercent)}</p>
                      <p className="text-[10px] text-slate-500 dark:text-[#8A8A8A]">{formatNumber(comparison.feedbackCompared)} records analysed by both providers</p>
                    </>
                  ) : (
                    <>
                      <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-[#D4D4D4]">Unavailable</p>
                      <p className="mt-1 text-[10px] leading-4 text-slate-500 dark:text-[#8A8A8A]">
                        {comparison?.note || 'No feedback has been analysed by both Gemini and the local model yet.'}
                      </p>
                    </>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-white/[0.07] dark:bg-white/[0.02]">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-[#8A8A8A]">Retraining threshold</p>
                  <p className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-white">
                    {formatNumber(training?.eligibleLabels)} / {formatNumber(training?.nextThreshold)}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-[#8A8A8A]">
                    {training?.labelsUntilRetrain != null ? `${formatNumber(training.labelsUntilRetrain)} more labels needed` : 'threshold unavailable'}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-500 dark:text-[#8A8A8A]">
                    <Clock size={10} /> Last successful training {relativeTime(activeEntry?.trainedAt)}
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-[#8A8A8A]">Promotion history</p>
                  <PanelLink to="/ml#versions">All versions</PanelLink>
                </div>
                {historyRows.length === 0 ? (
                  <p className="mt-2 text-[11px] text-slate-500 dark:text-[#8A8A8A]">No model versions recorded yet.</p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {historyRows.slice(0, 4).map((row) => (
                      <div key={row.version} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-1.5 text-[10px] dark:border-white/[0.06] dark:bg-white/[0.02]">
                        <span className="font-mono font-semibold text-slate-800 dark:text-[#E5E5E5]">{row.version}</span>
                        <StatusBadge tone={row.status === 'ACTIVE' ? 'green' : row.status === 'REJECTED' ? 'amber' : 'slate'}>{titleCase(row.status)}</StatusBadge>
                        <span className="text-slate-500 dark:text-[#8A8A8A]">sentiment F1 {ratio(row.sentimentMacroF1)} · category F1 {ratio(row.categoryMacroF1)}</span>
                        <span className="ml-auto text-slate-400 dark:text-[#777]">{formatDate(row.trainedAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {latestPromotion && (
                <p className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-[10px] leading-4 text-slate-500 dark:border-white/[0.06] dark:bg-white/[0.02] dark:text-[#8A8A8A]">
                  Latest decision: {latestPromotion.promoted ? 'promoted' : 'rejected'} against {latestPromotion.previousVersion || 'the previous champion'}.
                  {' '}{latestPromotion.reason}
                </p>
              )}
            </div>
          )}
        </Panel>
      </div>

      <Panel
        title="Model performance"
        description="Frozen-evaluation metrics for the active champion. External sentiment results and FeedbackIQ category results are separate evaluations."
        icon={Layers}
        action={<PanelLink to="/ml">Full evaluation</PanelLink>}
      >
        {ml.loading && !mlData ? (
          <Loading label="Loading model metrics…" />
        ) : ml.error ? (
          <div className="p-3"><ErrorState error={ml.error} onRetry={ml.reload} title="Could not load model metrics" /></div>
        ) : !externalEvaluation ? (
          <EmptyState
            icon={Layers}
            title="Model metrics are unavailable"
            description="The ML service did not return evaluation metrics. Start the Python service and refresh; no metrics are fabricated."
          />
        ) : (
          <div className="space-y-3 p-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <MiniStat label="Accuracy" value={formatPercent((externalEvaluation.accuracy || 0) * 100)} hint={`${formatNumber(externalEvaluation.support || activeMetrics?.support)} test rows`} tone="green" />
              <MiniStat label="Macro precision" value={ratio(externalEvaluation.macroPrecision)} hint="External sentiment test" tone="slate" />
              <MiniStat label="Macro recall" value={ratio(externalEvaluation.macroRecall)} hint="External sentiment test" tone="slate" />
              <MiniStat label="Macro F1" value={ratio(externalEvaluation.macroF1)} hint="External sentiment test" tone="blue" />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Tabs
                tabs={[
                  { value: 'sentiment', label: 'Sentiment', count: sentimentClasses.length },
                  { value: 'category', label: 'Category', count: categoryClasses.length },
                ]}
                active={perfTab}
                onChange={setPerfTab}
              />
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="blue">External sentiment test</StatusBadge>
                <StatusBadge tone="amber">FeedbackIQ category holdout</StatusBadge>
              </div>
            </div>

            {perfTab === 'sentiment' ? (
              <div className="grid gap-3 xl:grid-cols-2">
                <div className="overflow-x-auto">
                  <Table className="min-w-[460px]">
                    <TableHeader>
                      <TableRow className="border-slate-200 hover:bg-transparent dark:border-white/[0.08]">
                        <TableHead className="text-[10px] font-bold uppercase tracking-[0.1em]">Class</TableHead>
                        <TableHead className="text-right text-[10px] font-bold uppercase tracking-[0.1em]">Precision</TableHead>
                        <TableHead className="text-right text-[10px] font-bold uppercase tracking-[0.1em]">Recall</TableHead>
                        <TableHead className="text-right text-[10px] font-bold uppercase tracking-[0.1em]">F1</TableHead>
                        <TableHead className="text-right text-[10px] font-bold uppercase tracking-[0.1em]">Support</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sentimentClasses.map((row) => (
                        <TableRow key={row.label} className="border-slate-100 dark:border-white/[0.06]">
                          <TableCell className="text-[11px] font-semibold text-slate-700 dark:text-[#E5E5E5]">{titleCase(row.label)}</TableCell>
                          <TableCell className="text-right text-[11px] tabular-nums text-slate-600 dark:text-[#B3B3B3]">{ratio(row.precision)}</TableCell>
                          <TableCell className="text-right text-[11px] tabular-nums text-slate-600 dark:text-[#B3B3B3]">{ratio(row.recall)}</TableCell>
                          <TableCell className="text-right text-[11px] tabular-nums text-slate-600 dark:text-[#B3B3B3]">{ratio(row.f1)}</TableCell>
                          <TableCell className="text-right text-[11px] tabular-nums text-slate-600 dark:text-[#B3B3B3]">{formatNumber(row.support)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div>
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-[#8A8A8A]">Confusion matrix · true rows, predicted columns</p>
                  {sentimentMatrix.length === 0 ? (
                    <p className="text-[11px] text-slate-500 dark:text-[#8A8A8A]">Confusion matrix is not reported by the active model.</p>
                  ) : (
                    <Table className="min-w-[420px] border-separate border-spacing-1">
                      <TableHeader>
                        <TableRow className="border-0 hover:bg-transparent">
                          <TableHead className="h-7 w-20" />
                          {sentimentLabels.map((label) => (
                            <TableHead key={label} className="h-7 text-center text-[9px] font-bold uppercase tracking-wide text-slate-500 dark:text-[#8A8A8A]">
                              {titleCase(label)}
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sentimentMatrix.map((row, rowIndex) => (
                          <TableRow key={sentimentLabels[rowIndex] || rowIndex} className="border-0 hover:bg-transparent">
                            <TableCell className="p-1 text-[10px] font-semibold text-slate-600 dark:text-[#B3B3B3]">
                              {titleCase(sentimentLabels[rowIndex] || `Class ${rowIndex + 1}`)}
                            </TableCell>
                            {row.map((value, columnIndex) => (
                              <TableCell key={columnIndex} className="p-1">
                                <span
                                  className={classNames(
                                    'block rounded-md px-2 py-1.5 text-center text-[11px] tabular-nums',
                                    rowIndex === columnIndex
                                      ? 'bg-emerald-500/10 font-semibold text-emerald-700 dark:text-emerald-300'
                                      : value > 0
                                        ? 'bg-slate-100 text-slate-600 dark:bg-white/[0.04] dark:text-[#B3B3B3]'
                                        : 'text-slate-300 dark:text-[#555]',
                                  )}
                                >
                                  {formatNumber(value)}
                                </span>
                              </TableCell>
                            ))}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid gap-3 xl:grid-cols-2">
                {categoryClasses.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-[#8A8A8A]">Category per-class metrics are not reported by the active model.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table className="min-w-[460px]">
                      <TableHeader>
                        <TableRow className="border-slate-200 hover:bg-transparent dark:border-white/[0.08]">
                          <TableHead className="text-[10px] font-bold uppercase tracking-[0.1em]">Class</TableHead>
                          <TableHead className="text-right text-[10px] font-bold uppercase tracking-[0.1em]">Precision</TableHead>
                          <TableHead className="text-right text-[10px] font-bold uppercase tracking-[0.1em]">Recall</TableHead>
                          <TableHead className="text-right text-[10px] font-bold uppercase tracking-[0.1em]">F1</TableHead>
                          <TableHead className="text-right text-[10px] font-bold uppercase tracking-[0.1em]">Support</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {categoryClasses.map((row) => (
                          <TableRow key={row.label} className="border-slate-100 dark:border-white/[0.06]">
                            <TableCell className="text-[11px] font-semibold text-slate-700 dark:text-[#E5E5E5]">{titleCase(row.label)}</TableCell>
                            <TableCell className="text-right text-[11px] tabular-nums text-slate-600 dark:text-[#B3B3B3]">{ratio(row.precision)}</TableCell>
                            <TableCell className="text-right text-[11px] tabular-nums text-slate-600 dark:text-[#B3B3B3]">{ratio(row.recall)}</TableCell>
                            <TableCell className="text-right text-[11px] tabular-nums text-slate-600 dark:text-[#B3B3B3]">{ratio(row.f1)}</TableCell>
                            <TableCell className="text-right text-[11px] tabular-nums text-slate-600 dark:text-[#B3B3B3]">{formatNumber(row.support)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
                <div>
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-[#8A8A8A]">Confusion matrix · true rows, predicted columns</p>
                  {categoryMatrix.length === 0 ? (
                    <p className="text-[11px] text-slate-500 dark:text-[#8A8A8A]">Category confusion matrix is not reported by the active model.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table className="min-w-[720px] border-separate border-spacing-0.5">
                        <TableHeader>
                          <TableRow className="border-0 hover:bg-transparent">
                            <TableHead className="h-7 w-20" />
                            {categoryLabels.map((label) => (
                              <TableHead key={label} className="h-7 px-1 text-center text-[8px] font-bold uppercase tracking-wide text-slate-500 dark:text-[#8A8A8A]">
                                {titleCase(label).slice(0, 6)}
                              </TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {categoryMatrix.map((row, rowIndex) => (
                            <TableRow key={categoryLabels[rowIndex] || rowIndex} className="border-0 hover:bg-transparent">
                              <TableCell className="p-0.5 text-[9px] font-semibold text-slate-600 dark:text-[#B3B3B3]">
                                {titleCase(categoryLabels[rowIndex] || `C${rowIndex + 1}`).slice(0, 12)}
                              </TableCell>
                              {row.map((value, columnIndex) => (
                                <TableCell key={columnIndex} className="p-0.5">
                                  <span
                                    className={classNames(
                                      'block rounded px-1 py-1 text-center text-[9px] tabular-nums',
                                      rowIndex === columnIndex
                                        ? 'bg-emerald-500/10 font-semibold text-emerald-700 dark:text-emerald-300'
                                        : value > 0
                                          ? 'bg-slate-100 text-slate-600 dark:bg-white/[0.04] dark:text-[#B3B3B3]'
                                          : 'text-slate-300 dark:text-[#555]',
                                    )}
                                  >
                                    {value}
                                  </span>
                                </TableCell>
                              ))}
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200 pt-3 text-[10px] text-slate-500 dark:border-white/[0.08] dark:text-[#8A8A8A]">
              <span className="inline-flex items-center gap-1"><CheckCircle2 size={11} className="text-emerald-600 dark:text-emerald-400" /> External test was never used for tuning or fitting.</span>
              <span className="inline-flex items-center gap-1"><XCircle size={11} className="text-rose-600 dark:text-rose-400" /> Metrics are not human-level accuracy on production traffic.</span>
              <span>Category model: {categoryModel ? 'carried over from the champion' : 'not reported'}.</span>
            </div>
          </div>
        )}
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[11px] text-slate-500 dark:border-white/[0.08] dark:bg-[#0D0D0D] dark:text-[#8A8A8A]">
        <span>
          {formatNumber(overview.analyzedFeedback)} of {formatNumber(overview.totalFeedback)} records analysed ({formatPercent(coverage, 0)}). Last ingest {overview.lastIngestedAt ? relativeTime(overview.lastIngestedAt) : 'not available'}.
        </span>
        <div className="flex items-center gap-2">
          <Link to={`/products/${productId}/analysis`} className="font-medium text-slate-700 hover:text-slate-900 dark:text-[#D4D4D4] dark:hover:text-white">Run AI analysis</Link>
          <span className="text-slate-300 dark:text-[#444]">·</span>
          <Link to="/imports" className="font-medium text-slate-700 hover:text-slate-900 dark:text-[#D4D4D4] dark:hover:text-white">Import data</Link>
        </div>
      </div>
    </div>
  )
}
