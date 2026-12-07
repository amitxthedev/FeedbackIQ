import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Lightbulb, RefreshCw, Search, TrendingUp, ArrowUpRight, Loader2, AlertTriangle } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { api, errorMessage } from '../lib/api'
import { formatDate, formatNumber, formatPercent, priorityTone, titleCase } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Alert } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'

const badgeTone = { green:'border-emerald-500/20 bg-emerald-500/10 text-emerald-300', red:'border-rose-500/20 bg-rose-500/10 text-rose-300', amber:'border-amber-500/20 bg-amber-500/10 text-amber-300', blue:'border-sky-500/20 bg-sky-500/10 text-sky-300', violet:'border-violet-500/20 bg-violet-500/10 text-violet-300', slate:'border-white/10 bg-white/[0.05] text-[#B3B3B3]' }
function StatusBadge({ tone='slate', className='', children }) { return <Badge variant="outline" className={(badgeTone[tone]||badgeTone.slate) + ' ' + (className||'')}>{children}</Badge> }
function Select({ className='', children, ...props }) { return <select className={'h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ' + (className||'')} {...props}>{children}</select> }function PageHeader({ eyebrow, title, description, actions, meta }) { return (<div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0">{eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>{description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}{meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</div>) }function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><AlertTriangle size={22} className="text-rose-400" /><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }function CompactEmpty({ icon: Icon, children }) { return <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 px-4 py-6 text-center">{Icon && <Icon size={18} className="text-muted-foreground/60" />}<p className="max-w-xs text-xs leading-5 text-muted-foreground">{children}</p></div> }
function Modal({ open, onClose, title, description, children, footer }) { return (<Dialog open={open} onOpenChange={(v)=>{ if(!v) onClose(); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader><div>{children}</div>{footer && <DialogFooter>{footer}</DialogFooter>}</DialogContent></Dialog>) }
function Panel({ title, description, icon: Icon, action, children, className = '', bodyClassName = '' }) { return (<Card className={'flex min-w-0 flex-col overflow-hidden ' + (className||'')}><CardHeader className="flex flex-row items-start justify-between gap-3 border-b px-4 py-3 space-y-0"><div className="flex min-w-0 items-start gap-2.5">{Icon && <span className="mt-0.5 shrink-0 rounded-lg border bg-muted/50 p-1.5 text-muted-foreground"><Icon size={14} /></span>}<div className="min-w-0"><CardTitle className="text-[13px] font-semibold text-foreground">{title}</CardTitle>{description && <CardDescription className="mt-0.5 text-[11px] leading-4">{description}</CardDescription>}</div></div>{action && <div className="shrink-0">{action}</div>}</CardHeader><CardContent className={'min-h-0 flex-1 p-0 ' + (bodyClassName||'')}>{children}</CardContent></Card>) }
function MetricStrip({ items = [], columns = 4, className = '' }) { const grids = {2:'grid-cols-1 sm:grid-cols-2',3:'grid-cols-1 sm:grid-cols-3',4:'grid-cols-2 xl:grid-cols-4'}; return (<Card className={className}><div className={'grid gap-px bg-border ' + (grids[columns]||grids[4])}>{items.map((item)=>{ const Icon=item.icon; return <div key={item.label} className="min-w-0 bg-card px-4 py-3"><div className="flex items-center justify-between gap-2"><p className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{item.label}</p>{Icon && <span className="rounded-md bg-muted p-1.5 text-muted-foreground"><Icon size={13} /></span>}</div><p className="mt-1.5 text-[22px] font-semibold leading-none tracking-tight text-foreground">{item.value}</p>{item.hint && <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.hint}</p>}</div> })}</div></Card>) }


const sorts = [
  ['score', 'Priority score'],
  ['volume', 'Request volume'],
  ['negative', 'Negative context'],
  ['recent', 'Most recent'],
]

export default function FeatureRequestsPage() {
  const { productId } = useParams()
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [priority, setPriority] = useState('')
  const [sort, setSort] = useState('score')
  const [detailKey, setDetailKey] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const { data, loading, error, reload } = useAsync(async () => {
    const response = await api.get(`/products/${productId}/features`)
    return response.data
  }, [productId])

  const features = useMemo(() => {
    const search = query.trim().toLowerCase()
    const list = (data || []).filter((feature) => {
      if (priority && feature.priority !== priority) return false
      if (search && !`${feature.name} ${feature.key}`.toLowerCase().includes(search)) return false
      return true
    })
    return [...list].sort((a, b) => {
      if (sort === 'volume') return b.requestCount - a.requestCount
      if (sort === 'negative') return b.negativeContextPercent - a.negativeContextPercent
      if (sort === 'recent') return new Date(b.lastRequestedAt || 0) - new Date(a.lastRequestedAt || 0)
      return b.priorityScore - a.priorityScore
    })
  }, [data, query, priority, sort])

  const openDetail = async (key) => {
    setDetailKey(key)
    setDetail(null)
    setDetailLoading(true)
    try {
      const response = await api.get(`/products/${productId}/features/${encodeURIComponent(key)}`)
      setDetail(response.data)
    } catch (err) {
      toast.error(errorMessage(err, 'Unable to load the feature detail.'))
      setDetailKey(null)
    } finally {
      setDetailLoading(false)
    }
  }

  if (loading) return <Loading label="Scoring feature requests…" full />
  if (error) return <ErrorState error={error} onRetry={reload} />

  const items = Array.isArray(data) ? data : []
  const totalRequests = items.reduce((sum, feature) => sum + feature.requestCount, 0)
  const highPriority = items.filter((feature) => ['HIGH', 'CRITICAL'].includes(feature.priority)).length
  const avgNegative = items.length ? items.reduce((sum, feature) => sum + feature.negativeContextPercent, 0) / items.length : 0

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Feature requests"
        title="Roadmap demand"
        description="Requests are grouped into features and scored on volume, negative context, urgency and recency — the weights are fixed and documented."
        actions={
          <Button variant="secondary" size="sm" onClick={reload}>
            <RefreshCw size={14} /> Refresh
          </Button>
        }
      />

      <MetricStrip
        items={[
          { label: 'Distinct features', value: formatNumber(items.length), hint: `${formatNumber(totalRequests)} total mentions`, icon: Lightbulb, tone: 'violet' },
          { label: 'High priority', value: formatNumber(highPriority), hint: 'Top of the roadmap', icon: TrendingUp, tone: 'amber' },
          { label: 'Total mentions', value: formatNumber(totalRequests), hint: 'Across every feature theme', icon: Lightbulb, tone: 'brand' },
          { label: 'Average negative context', value: formatPercent(avgNegative), hint: 'Share of mentions with negative sentiment', icon: TrendingUp, tone: 'red' },
        ]}
        columns={4}
      />

      <Card className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input className="pl-8" placeholder="Search feature requests" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <Select value={priority} onChange={(e) => setPriority(e.target.value)} className="sm:w-36">
            <option value="">Any priority</option>
            {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
          </Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value)} className="sm:w-44">
            {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </div>
      </Card>

      <Panel
        icon={Lightbulb}
        title="Feature demand"
        description="Ranked by the selected score"
        action={<StatusBadge tone="slate">{formatNumber(features.length)} shown</StatusBadge>}
        bodyClassName="divide-y divide-slate-100"
      >
        {features.length === 0 ? (
          <CompactEmpty icon={Lightbulb}>No feature requests match the filters. Requests appear when analysed feedback mentions a new capability.</CompactEmpty>
        ) : (
          features.map((feature, index) => (
            <div key={feature.key} className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 dark:bg-slate-950/40 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{feature.name}</p>
                    <StatusBadge tone={priorityTone[feature.priority] || 'slate'}>{titleCase(feature.priority)}</StatusBadge>
                    {feature.averageUrgency && <StatusBadge tone="slate">{titleCase(feature.averageUrgency)} urgency</StatusBadge>}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {formatNumber(feature.requestCount)} requests · {formatNumber(feature.negativeCount)} negative · {formatPercent(feature.negativeContextPercent, 0)} neg. context · last requested {formatDate(feature.lastRequestedAt)}
                  </p>
                  {feature.exampleFeedback[0] && (
                    <p className="mt-1 line-clamp-1 text-[11px] italic text-slate-400">“{feature.exampleFeedback[0]}”</p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-4">
                <div className="w-14 text-right">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{feature.priorityScore.toFixed(1)}</p>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">score</p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => openDetail(feature.key)}>
                  Evidence <ArrowUpRight size={13} />
                </Button>
              </div>
            </div>
          ))
        )}
      </Panel>

      <Modal
        open={Boolean(detailKey)}
        onClose={() => { setDetailKey(null); setDetail(null) }}
        title={detail?.feature?.name || 'Feature request'}
        description={detail?.feature ? `${detail.feature.requestCount} mentions - score ${detail.feature.priorityScore.toFixed(1)}` : 'Loading evidence...'}
        size="lg"
      >
        {detailLoading ? (
          <Loading label="Loading evidence…" />
        ) : detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['Priority', titleCase(detail.feature.priority)],
                ['Requests', formatNumber(detail.feature.requestCount)],
                ['Negative', formatNumber(detail.feature.negativeCount)],
                ['Neg. context', formatPercent(detail.feature.negativeContextPercent, 0)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-md bg-slate-50 dark:bg-slate-950/40 px-3 py-2 ring-1 ring-inset ring-slate-100 dark:ring-slate-800">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{value}</p>
                </div>
              ))}
            </div>
            <Alert tone="blue" title="How the score is computed">
              Volume (40%), negative context (30%), urgency (20%) and recency (10%). Scores are relative to the
              current feedback window for this product.
            </Alert>
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Related feedback</p>
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {detail.relatedFeedback.map((item) => (
                  <div key={item.id} className="rounded-md border border-slate-100 px-3 py-2">
                    <p className="text-xs text-slate-700 dark:text-slate-300">{item.originalText}</p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {item.authorName || 'Anonymous'} · {titleCase(item.sentiment || 'pending')} · {formatDate(item.submittedAt, true)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <Alert tone="amber">The feature evidence could not be loaded.</Alert>
        )}
      </Modal>
    </div>
  )
}