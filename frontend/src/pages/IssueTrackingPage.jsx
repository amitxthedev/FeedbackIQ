import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AlertTriangle, Filter, Search, Wrench, Layers, ArrowUpRight, Loader2, Copy } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { api, errorMessage } from '../lib/api'
import { formatDate, formatNumber, formatPercent, priorityTone, relativeTime, statusTone, titleCase } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Alert } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'

const badgeTone = { green:'border-emerald-500/20 bg-emerald-500/10 text-emerald-300', red:'border-rose-500/20 bg-rose-500/10 text-rose-300', amber:'border-amber-500/20 bg-amber-500/10 text-amber-300', blue:'border-sky-500/20 bg-sky-500/10 text-sky-300', violet:'border-violet-500/20 bg-violet-500/10 text-violet-300', slate:'border-white/10 bg-white/[0.05] text-[#B3B3B3]' }
function StatusBadge({ tone='slate', className='', children }) { return <Badge variant="outline" className={(badgeTone[tone]||badgeTone.slate) + ' ' + (className||'')}>{children}</Badge> }
function Select({ className='', children, ...props }) { return <select className={'h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ' + (className||'')} {...props}>{children}</select> }
function Field({ label, hint, children, required=false }) { return <label className="block space-y-1.5"><span className="block text-xs font-medium text-muted-foreground">{label}{required && <span className="ml-1 text-rose-400">*</span>}</span>{children}{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</label> }
function PageHeader({ eyebrow, title, description, actions, meta }) { return (<div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0">{eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>{description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}{meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</div>) }
function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><AlertTriangle size={22} className="text-rose-400" /><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }
function CompactEmpty({ icon: Icon, children }) { return <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 px-4 py-6 text-center">{Icon && <Icon size={18} className="text-muted-foreground/60" />}<p className="max-w-xs text-xs leading-5 text-muted-foreground">{children}</p></div> }
function Modal({ open, onClose, title, description, children, footer }) { return (<Dialog open={open} onOpenChange={(v)=>{ if(!v) onClose(); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader><div>{children}</div>{footer && <DialogFooter>{footer}</DialogFooter>}</DialogContent></Dialog>) }
function Tabs({ tabs, active, onChange }) { return <div className="inline-flex rounded-lg border border-white/15 bg-white/[0.06] p-0.5">{tabs.map((tab) => { const value = typeof tab === 'string' ? tab : tab.value; const label = typeof tab === 'string' ? tab : tab.label; return <button key={value} type="button" onClick={() => onChange(value)} className={(active === value ? 'bg-white text-black shadow-sm ' : 'bg-transparent text-[#D4D4D4] hover:bg-white/10 hover:text-white ') + 'rounded-md px-3 py-1.5 text-xs font-medium transition-colors'}>{label}</button> })}</div> }
function Panel({ title, description, icon: Icon, action, children, className = '', bodyClassName = '' }) { return (<Card className={'flex min-w-0 flex-col overflow-hidden ' + (className||'')}><CardHeader className="flex flex-row items-start justify-between gap-3 border-b px-4 py-3 space-y-0"><div className="flex min-w-0 items-start gap-2.5">{Icon && <span className="mt-0.5 shrink-0 rounded-lg border bg-muted/50 p-1.5 text-muted-foreground"><Icon size={14} /></span>}<div className="min-w-0"><CardTitle className="text-[13px] font-semibold text-foreground">{title}</CardTitle>{description && <CardDescription className="mt-0.5 text-[11px] leading-4">{description}</CardDescription>}</div></div>{action && <div className="shrink-0">{action}</div>}</CardHeader><CardContent className={'min-h-0 flex-1 p-0 ' + (bodyClassName||'')}>{children}</CardContent></Card>) }
function MetricStrip({ items = [], columns = 4, className = '' }) { const grids = {2:'grid-cols-1 sm:grid-cols-2',3:'grid-cols-1 sm:grid-cols-3',4:'grid-cols-2 xl:grid-cols-4'}; return (<Card className={className}><div className={'grid gap-px bg-border ' + (grids[columns]||grids[4])}>{items.map((item)=>{ const Icon=item.icon; return <div key={item.label} className="min-w-0 bg-card px-4 py-3"><div className="flex items-center justify-between gap-2"><p className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{item.label}</p>{Icon && <span className="rounded-md bg-muted p-1.5 text-muted-foreground"><Icon size={13} /></span>}</div><p className="mt-1.5 text-[22px] font-semibold leading-none tracking-tight text-foreground">{item.value}</p>{item.hint && <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.hint}</p>}</div> })}</div></Card>) }


const priorities = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']
const statuses = ['OPEN', 'ACKNOWLEDGED', 'RESOLVED']
const categories = ['UI_UX', 'PERFORMANCE', 'PRICING', 'AUTHENTICATION', 'PAYMENT', 'SECURITY', 'BUG_REPORT', 'CUSTOMER_SUPPORT', 'FEATURE_REQUEST', 'OTHER']

export default function IssueTrackingPage() {
  const { productId } = useParams()
  const toast = useToast()
  const [tab, setTab] = useState('issues')
  const [priority, setPriority] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [rebuilding, setRebuilding] = useState(false)
  const [detailId, setDetailId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [updating, setUpdating] = useState(false)

  const { data, loading, error, reload } = useAsync(async () => {
    const [issues, duplicates] = await Promise.all([
      api.get(`/products/${productId}/issues`),
      api.get(`/products/${productId}/issues/duplicates`, { params: { threshold: 0.62, limit: 6 } }),
    ])
    return { issues: issues.data, duplicates: duplicates.data }
  }, [productId])

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase()
    return (data?.issues || []).filter((issue) => {
      if (priority && issue.priority !== priority) return false
      if (status && issue.status !== status) return false
      if (category && issue.category !== category) return false
      if (search && !`${issue.title} ${issue.description || ''} ${issue.category}`.toLowerCase().includes(search)) return false
      return true
    })
  }, [data, priority, status, category, query])

  const openDetail = async (issueId) => {
    setDetailId(issueId)
    setDetail(null)
    setDetailLoading(true)
    try {
      const response = await api.get(`/products/${productId}/issues/${issueId}`)
      setDetail(response.data)
    } catch (err) {
      toast.error(errorMessage(err, 'Unable to load the issue detail.'))
      setDetailId(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const updateStatus = async (nextStatus) => {
    if (!detail?.issue) return
    setUpdating(true)
    try {
      await api.patch(`/products/${productId}/issues/${detail.issue.id}/status`, { status: nextStatus })
      toast.success(`Issue marked ${titleCase(nextStatus)}.`)
      setDetail((current) => current ? { ...current, issue: { ...current.issue, status: nextStatus } } : current)
      reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Unable to update the issue status.'))
    } finally {
      setUpdating(false)
    }
  }

  const rebuild = async () => {
    setRebuilding(true)
    try {
      const { data: result } = await api.post(`/products/${productId}/issues/rebuild`)
      toast.success(`Rebuilt ${result.groupsCreated + result.groupsUpdated} issue groups from ${result.feedbackGrouped} feedback records.`)
      reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Unable to rebuild issues.'))
    } finally {
      setRebuilding(false)
    }
  }

  if (loading) return <Loading label="Building issue intelligence…" full />
  if (error) return <ErrorState error={error} onRetry={reload} />

  const issues = data?.issues || []
  const duplicates = data?.duplicates || []
  const openCount = issues.filter((issue) => issue.status !== 'RESOLVED').length
  const highCount = issues.filter((issue) => issue.status !== 'RESOLVED' && ['HIGH', 'CRITICAL'].includes(issue.priority)).length
  const criticalCount = issues.filter((issue) => issue.status !== 'RESOLVED' && issue.priority === 'CRITICAL').length
  const linkedFeedback = issues.reduce((sum, issue) => sum + (issue.feedbackCount || 0), 0)

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Issue tracking"
        title="Recurring issues"
        description="Feedback is grouped by category and topic. The priority score is a transparent weighted formula, not a black box."
        actions={
          <Button variant="secondary" size="sm" loading={rebuilding} onClick={rebuild}>
            <Wrench size={14} /> Rebuild groups
          </Button>
        }
      />

      <MetricStrip
        items={[
          { label: 'Issue groups', value: formatNumber(issues.length), hint: `${formatNumber(openCount)} open`, icon: Layers, tone: 'brand' },
          { label: 'High priority', value: formatNumber(highCount), hint: `${formatNumber(criticalCount)} critical`, icon: Filter, tone: 'red' },
          { label: 'Linked feedback', value: formatNumber(linkedFeedback), hint: 'Records inside issue groups', icon: ArrowUpRight, tone: 'green' },
          { label: 'Duplicate clusters', value: formatNumber(duplicates.length), hint: '0.62 cosine similarity', icon: Copy, tone: 'amber' },
        ]}
        columns={4}
      />

      <Card className="p-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            tabs={[
              { value: 'issues', label: 'Issue groups', count: issues.length },
              { value: 'duplicates', label: 'Duplicate clusters', count: duplicates.length },
            ]}
            active={tab}
            onChange={setTab}
          />
          {tab === 'issues' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input className="w-48 pl-8" placeholder="Search issues" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <Select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-32">
                <option value="">Priority</option>
                {priorities.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </Select>
              <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-32">
                <option value="">Status</option>
                {statuses.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </Select>
              <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-36">
                <option value="">Category</option>
                {categories.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </Select>
            </div>
          )}
        </div>
      </Card>

      {tab === 'issues' ? (
        <Panel
          icon={Layers}
          title="Issue groups"
          description="Grouped by category and topic, ranked by weighted priority score"
          action={<StatusBadge tone="slate">{formatNumber(filtered.length)} shown</StatusBadge>}
          bodyClassName="divide-y divide-slate-100"
        >
          {filtered.length === 0 ? (
            <CompactEmpty icon={Filter}>No issues match the filters. Clear them or rebuild issue groups.</CompactEmpty>
          ) : (
            filtered.map((issue) => (
              <div key={issue.id} className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 dark:bg-slate-950/40 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{issue.title}</p>
                    <StatusBadge tone={priorityTone[issue.priority] || 'slate'}>{titleCase(issue.priority)}</StatusBadge>
                    <StatusBadge tone={statusTone[issue.status] || 'slate'}>{titleCase(issue.status)}</StatusBadge>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {titleCase(issue.category)} · {formatNumber(issue.feedbackCount)} mentions · {formatPercent(issue.negativePercent, 0)} negative · {titleCase(issue.dominantSeverity || '—')} severity · last seen {relativeTime(issue.lastSeenAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  <div className="w-14 text-right">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{issue.priorityScore.toFixed(1)}</p>
                    <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">score</p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => openDetail(issue.id)}>
                    Inspect <ArrowUpRight size={13} />
                  </Button>
                </div>
              </div>
            ))
          )}
        </Panel>
      ) : (
        <Panel
          icon={Copy}
          title="Duplicate clusters"
          description="TF-IDF cosine similarity above the 0.62 threshold"
          action={<StatusBadge tone="slate">{formatNumber(duplicates.length)} clusters</StatusBadge>}
          bodyClassName="divide-y divide-slate-100"
        >
          {duplicates.length === 0 ? (
            <CompactEmpty icon={Copy}>No feedback pairs exceeded the similarity threshold.</CompactEmpty>
          ) : (
            duplicates.map((cluster, index) => (
              <div key={`${cluster.title}-${index}`} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{cluster.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{titleCase(cluster.category)} · {cluster.size} records</p>
                  </div>
                  <div className="flex gap-2">
                    <StatusBadge tone="violet">avg {(cluster.averageSimilarity * 100).toFixed(0)}%</StatusBadge>
                    <StatusBadge tone="blue">max {(cluster.maxSimilarity * 100).toFixed(0)}%</StatusBadge>
                  </div>
                </div>
                <div className="mt-2 grid gap-1 sm:grid-cols-2">
                  {cluster.feedback.slice(0, 4).map((item) => (
                    <p key={item.id} className="line-clamp-1 rounded bg-slate-50 dark:bg-slate-950/40 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-400">{item.originalText}</p>
                  ))}
                </div>
              </div>
            ))
          )}
        </Panel>
      )}

      <Modal
        open={Boolean(detailId)}
        onClose={() => { setDetailId(null); setDetail(null) }}
        title={detail?.issue?.title || 'Issue detail'}
        description={detail?.issue ? `${titleCase(detail.issue.category)} - ${detail.issue.feedbackCount} linked records` : 'Loading issue detail...'}
        size="lg"
        footer={
          detail ? (
            <>
              <Field label="Status" className="mr-auto w-40">
                <Select value={detail?.issue?.status || ''} onChange={(e) => updateStatus(e.target.value)} disabled={updating || !detail?.issue}>
                  {statuses.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
                </Select>
              </Field>
              <Button variant="secondary" onClick={() => { setDetailId(null); setDetail(null) }}>Close</Button>
            </>
          ) : null
        }
      >
        {detailLoading ? (
          <Loading label="Loading issue…" />
        ) : detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['Priority', titleCase(detail.issue.priority)],
                ['Score', detail.issue.priorityScore.toFixed(1)],
                ['Negative', formatPercent(detail.issue.negativePercent, 0)],
                ['Avg severity', detail.issue.avgSeverity ? detail.issue.avgSeverity.toFixed(1) : '—'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-md bg-slate-50 dark:bg-slate-950/40 px-3 py-2 ring-1 ring-inset ring-slate-100 dark:ring-slate-800">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{value}</p>
                </div>
              ))}
            </div>
            {detail.topPhrases.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Top phrases</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {detail.topPhrases.map((phrase) => <StatusBadge key={phrase} tone="blue">{phrase}</StatusBadge>)}
                </div>
              </div>
            )}
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Linked feedback</p>
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {detail.feedback.map((item) => (
                  <div key={item.id} className="rounded-md border border-slate-100 px-3 py-2">
                    <p className="text-xs text-slate-700 dark:text-slate-300">{item.originalText}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{item.authorName || 'Anonymous'} · {formatDate(item.submittedAt, true)}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between rounded-md bg-slate-50 dark:bg-slate-950/40 px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1"><Layers size={12} /> First seen {formatDate(detail.issue.firstSeenAt, true)}</span>
              <span>Last seen {formatDate(detail.issue.lastSeenAt, true)}</span>
            </div>
          </div>
        ) : (
          <Alert tone="amber">The issue detail could not be loaded.</Alert>
        )}
      </Modal>
    </div>
  )
}