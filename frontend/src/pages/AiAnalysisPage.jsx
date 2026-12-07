import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { BrainCircuit, CheckCircle2, RefreshCw, Sparkles, XCircle, Cpu, Play, ShieldCheck } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { api, errorMessage } from '../lib/api'
import { formatDate, formatNumber, formatPercent, relativeTime, statusTone, titleCase } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { Loader2, AlertTriangle } from 'lucide-react'

const badgeTone = { green:'border-emerald-500/20 bg-emerald-500/10 text-emerald-300', red:'border-rose-500/20 bg-rose-500/10 text-rose-300', amber:'border-amber-500/20 bg-amber-500/10 text-amber-300', blue:'border-sky-500/20 bg-sky-500/10 text-sky-300', violet:'border-violet-500/20 bg-violet-500/10 text-violet-300', slate:'border-white/10 bg-white/[0.05] text-[#B3B3B3]' }
function StatusBadge({ tone='slate', className='', children }) { return <Badge variant="outline" className={(badgeTone[tone]||badgeTone.slate) + ' ' + (className||'')}>{children}</Badge> }
function Select({ className='', children, ...props }) { return <select className={'h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ' + (className||'')} {...props}>{children}</select> }
function Field({ label, hint, children, required=false }) { return <label className="block space-y-1.5"><span className="block text-xs font-medium text-muted-foreground">{label}{required && <span className="ml-1 text-rose-400">*</span>}</span>{children}{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</label> }
function PageHeader({ eyebrow, title, description, actions, meta }) { return (<div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0">{eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>{description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}{meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</div>) }
function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><AlertTriangle size={22} className="text-rose-400" /><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }
function CompactEmpty({ icon: Icon, children }) { return <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 px-4 py-6 text-center">{Icon && <Icon size={18} className="text-muted-foreground/60" />}<p className="max-w-xs text-xs leading-5 text-muted-foreground">{children}</p></div> }
function Panel({ title, description, icon: Icon, action, children, className = '', bodyClassName = '' }) { return (<Card className={'flex min-w-0 flex-col overflow-hidden ' + (className||'')}><CardHeader className="flex flex-row items-start justify-between gap-3 border-b px-4 py-3 space-y-0"><div className="flex min-w-0 items-start gap-2.5">{Icon && <span className="mt-0.5 shrink-0 rounded-lg border bg-muted/50 p-1.5 text-muted-foreground"><Icon size={14} /></span>}<div className="min-w-0"><CardTitle className="text-[13px] font-semibold text-foreground">{title}</CardTitle>{description && <CardDescription className="mt-0.5 text-[11px] leading-4">{description}</CardDescription>}</div></div>{action && <div className="shrink-0">{action}</div>}</CardHeader><CardContent className={'min-h-0 flex-1 p-0 ' + (bodyClassName||'')}>{children}</CardContent></Card>) }
function MetricStrip({ items = [], columns = 4, className = '' }) { const grids = {2:'grid-cols-1 sm:grid-cols-2',3:'grid-cols-1 sm:grid-cols-3',4:'grid-cols-2 xl:grid-cols-4'}; return (<Card className={className}><div className={'grid gap-px bg-border ' + (grids[columns]||grids[4])}>{items.map((item)=>{ const Icon=item.icon; return <div key={item.label} className="min-w-0 bg-card px-4 py-3"><div className="flex items-center justify-between gap-2"><p className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{item.label}</p>{Icon && <span className="rounded-md bg-muted p-1.5 text-muted-foreground"><Icon size={13} /></span>}</div><p className="mt-1.5 text-[22px] font-semibold leading-none tracking-tight text-foreground">{item.value}</p>{item.hint && <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.hint}</p>}</div> })}</div></Card>) }


export default function AiAnalysisPage() {
  const { productId } = useParams()
  const toast = useToast()
  const [scope, setScope] = useState('PENDING')
  const [provider, setProvider] = useState('')
  const [batchSize, setBatchSize] = useState(5)
  const [starting, setStarting] = useState(false)
  const [page, setPage] = useState(0)
  const pollRef = useRef(null)

  const { data, loading, error, reload } = useAsync(async () => {
    const [jobs, providers, comparison, overview] = await Promise.all([
      api.get(`/products/${productId}/analysis/jobs`, { params: { page, size: 8 } }),
      api.get('/system/ai-providers'),
      api.get(`/products/${productId}/analysis/comparison`),
      api.get(`/products/${productId}/analytics/overview`),
    ])
    return {
      jobs: jobs.data,
      providers: providers.data,
      comparison: comparison.data,
      overview: overview.data,
    }
  }, [productId, page])

  const jobs = data?.jobs || { content: [], totalElements: 0, totalPages: 0, page: 0, size: 10 }
  const providers = data?.providers || []
  const comparison = data?.comparison
  const overview = data?.overview
  const activeJobs = (jobs.content || []).filter((job) => ['QUEUED', 'RUNNING'].includes(job.status))
  const hasActive = activeJobs.length > 0

  useEffect(() => {
    if (!hasActive) {
      if (pollRef.current) window.clearInterval(pollRef.current)
      pollRef.current = null
      return undefined
    }
    pollRef.current = window.setInterval(reload, 4000)
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [hasActive, reload])

  const start = async (event) => {
    event.preventDefault()
    setStarting(true)
    try {
      const { data: job } = await api.post(`/products/${productId}/analysis`, {
        scope,
        provider: provider || undefined,
        batchSize: Number(batchSize),
      })
      toast.success(`Analysis job #${job.id} queued with ${titleCase(job.provider)}.`)
      setPage(0)
      await reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Unable to start the analysis job.'))
    } finally {
      setStarting(false)
    }
  }

  if (loading && !data) return <Loading label="Loading analysis configuration…" full />
  if (error) return <ErrorState error={error} onRetry={reload} />

  const selectedProvider = providers.find((item) => item.id === (provider || ''))
  const activeProvider = providers.find((item) => item.available)

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="AI analysis"
        title="Analysis pipeline"
        description="Run sentiment, category, urgency and feature extraction across this product's feedback. Every provider response and failure is persisted."
        actions={
          <Button variant="secondary" size="sm" onClick={reload}>
            <RefreshCw size={14} /> Refresh
          </Button>
        }
      />

      <MetricStrip
        items={[
          { label: 'Analysed feedback', value: formatNumber(overview.analyzedFeedback), hint: `${formatNumber(overview.pendingFeedback)} pending`, icon: CheckCircle2, tone: 'green' },
          { label: 'Active provider', value: activeProvider ? titleCase(activeProvider.id) : 'None', hint: activeProvider.model || 'No provider available', icon: Sparkles, tone: 'violet' },
          { label: 'Gemini analyses', value: formatNumber(comparison.geminiAnalyses), hint: 'LLM provider runs', icon: BrainCircuit, tone: 'brand' },
          { label: 'Local analyses', value: formatNumber(comparison.localAnalyses), hint: 'ML or rule baseline', icon: Cpu, tone: 'slate' },
        ]}
        columns={4}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel
          className="xl:col-span-4"
          icon={Play}
          title="Start a job"
          description="Processing runs asynchronously in the background"
        >
          <form onSubmit={start} className="space-y-3 p-4">
            <Field label="Scope">
              <Select value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="PENDING">Pending feedback only</option>
                <option value="FAILED">Previously failed records</option>
                <option value="ALL">All feedback (re-analyse)</option>
              </Select>
            </Field>
            <Field label="Provider" hint="Auto uses the fast local model; pick Gemini only when you want cloud analysis.">
              <Select value={provider} onChange={(e) => setProvider(e.target.value)}>
                <option value="">Auto — local model</option>
                {providers.map((item) => (
                  <option key={item.id} value={item.id} disabled={!item.available}>
                    {titleCase(item.id)} {item.available ? '' : '— unavailable'}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Batch size" hint="1–20 records per provider call.">
              <Select value={batchSize} onChange={(e) => setBatchSize(e.target.value)}>
                {[1, 3, 5, 10, 20].map((value) => <option key={value} value={value}>{value}</option>)}
              </Select>
            </Field>
            {selectedProvider && !selectedProvider.available && (
              <Alert tone="amber">{selectedProvider.detail}</Alert>
            )}
            <Button type="submit" loading={starting} className="w-full">
              <Play size={15} /> Queue analysis
            </Button>
          </form>
        </Panel>

        <Panel
          className="xl:col-span-8"
          icon={ShieldCheck}
          title="Provider status"
          description="Availability reported from the real backend configuration"
          action={<StatusBadge tone={activeProvider ? 'green' : 'amber'}>{providers.filter((item) => item.available).length} available</StatusBadge>}
        >
          <div className="divide-y divide-slate-100">
            {providers.map((item) => (
              <div key={item.id} className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${item.available ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                    {item.available ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{item.name}</p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{item.model || 'Model not configured'}</p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2 pl-9 sm:pl-0">
                  <StatusBadge tone={item.available ? 'green' : item.configured ? 'amber' : 'slate'}>
                    {item.available ? 'Available' : item.configured ? 'Configured, unreachable' : 'Not configured'}
                  </StatusBadge>
                  <span className="max-w-sm truncate text-[11px] text-slate-500 dark:text-slate-400" title={item.detail}>{item.detail}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 px-4 py-3 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
            <p className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300"><ShieldCheck size={12} /> How the fallback works</p>
            <p className="mt-1">{comparison.note}</p>
            {comparison.feedbackCompared > 0 && (
              <p className="mt-1">
                Sentiment agreement across {formatNumber(comparison.feedbackCompared)} records:{' '}
                <strong>{formatPercent(comparison.sentimentAgreementPercent)}</strong>. Category agreement:{' '}
                <strong>{formatPercent(comparison.categoryAgreementPercent)}</strong>.
              </p>
            )}
          </div>
        </Panel>
      </div>

      <Panel
        icon={BrainCircuit}
        title="Analysis jobs"
        description="Queued, running and completed jobs"
        action={
          hasActive ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700">
              <Loader2 size={13} className="animate-spin" /> {activeJobs.length} active · polling
            </span>
          ) : (
            <StatusBadge tone="slate">{formatNumber(jobs.totalElements || jobs.content.length)} jobs</StatusBadge>
          )
        }
        bodyClassName="flex flex-col"
      >
        {jobs.content.length === 0 ? (
          <CompactEmpty icon={BrainCircuit}>Queue a job to analyse pending feedback.</CompactEmpty>
        ) : (
          <div className="max-h-[280px] divide-y divide-slate-100 overflow-y-auto">
            {jobs.content.map((job) => {
              const progress = job.totalItems > 0 ? Math.round(((job.processedItems + job.failedItems) / job.totalItems) * 100) : 0
              return (
                <div key={job.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-200">Job #{job.id}</span>
                      <StatusBadge tone={statusTone[job.status] || 'slate'}>{titleCase(job.status)}</StatusBadge>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">{titleCase(job.provider)} · {job.scope}</span>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">{relativeTime(job.createdAt)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${job.status === 'FAILED' ? 'bg-rose-500' : job.status === 'PARTIAL' ? 'bg-amber-500' : 'bg-brand-500'}`}
                      style={{ width: `${Math.min(100, progress)}%` }}
                    />
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{formatNumber(job.processedItems)} processed</span>
                    <span>{formatNumber(job.failedItems)} failed</span>
                    <span>{formatNumber(job.totalItems)} total</span>
                    {job.startedAt && <span>started {formatDate(job.startedAt, true)}</span>}
                    {job.completedAt && <span>finished {formatDate(job.completedAt, true)}</span>}
                  </div>
                  {job.errorMessage && <p className="mt-1 text-[11px] text-rose-600">{job.errorMessage}</p>}
                </div>
              )
            })}
          </div>
        )}
        {jobs.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 px-4 py-2.5">
            <span className="text-xs text-slate-500 dark:text-slate-400">Page {jobs.page + 1} of {jobs.totalPages}</span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 0} onClick={() => setPage((value) => value - 1)}>Previous</Button>
              <Button variant="secondary" size="sm" disabled={page >= jobs.totalPages - 1} onClick={() => setPage((value) => value + 1)}>Next</Button>
            </div>
          </div>
        )}
      </Panel>
    </div>
  )
}