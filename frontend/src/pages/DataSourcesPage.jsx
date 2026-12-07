import { Link } from 'react-router-dom'
import { Activity, Database, Inbox, RefreshCw, Upload, Workflow } from 'lucide-react'
import { api } from '../lib/api'
import { formatDate, formatNumber, relativeTime, titleCase } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { Loader2, AlertTriangle } from 'lucide-react'

const badgeTone = { green:'border-emerald-500/20 bg-emerald-500/10 text-emerald-300', red:'border-rose-500/20 bg-rose-500/10 text-rose-300', amber:'border-amber-500/20 bg-amber-500/10 text-amber-300', blue:'border-sky-500/20 bg-sky-500/10 text-sky-300', violet:'border-violet-500/20 bg-violet-500/10 text-violet-300', slate:'border-white/10 bg-white/[0.05] text-[#B3B3B3]' }
function StatusBadge({ tone='slate', className='', children }) { return <Badge variant="outline" className={(badgeTone[tone]||badgeTone.slate) + ' ' + (className||'')}>{children}</Badge> }
function PageHeader({ eyebrow, title, description, actions, meta }) { return (<div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0">{eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>{description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}{meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</div>) }
function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><AlertTriangle size={22} className="text-rose-400" /><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }
function CompactEmpty({ icon: Icon, children }) { return <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 px-4 py-6 text-center">{Icon && <Icon size={18} className="text-muted-foreground/60" />}<p className="max-w-xs text-xs leading-5 text-muted-foreground">{children}</p></div> }
function Panel({ title, description, icon: Icon, action, children, className = '', bodyClassName = '' }) { return (<Card className={'flex min-w-0 flex-col overflow-hidden ' + (className||'')}><CardHeader className="flex flex-row items-start justify-between gap-3 border-b px-4 py-3 space-y-0"><div className="flex min-w-0 items-start gap-2.5">{Icon && <span className="mt-0.5 shrink-0 rounded-lg border bg-muted/50 p-1.5 text-muted-foreground"><Icon size={14} /></span>}<div className="min-w-0"><CardTitle className="text-[13px] font-semibold text-foreground">{title}</CardTitle>{description && <CardDescription className="mt-0.5 text-[11px] leading-4">{description}</CardDescription>}</div></div>{action && <div className="shrink-0">{action}</div>}</CardHeader><CardContent className={'min-h-0 flex-1 p-0 ' + (bodyClassName||'')}>{children}</CardContent></Card>) }
function MetricStrip({ items = [], columns = 4, className = '' }) { const grids = {2:'grid-cols-1 sm:grid-cols-2',3:'grid-cols-1 sm:grid-cols-3',4:'grid-cols-2 xl:grid-cols-4'}; return (<Card className={className}><div className={'grid gap-px bg-border ' + (grids[columns]||grids[4])}>{items.map((item)=>{ const Icon=item.icon; return <div key={item.label} className="min-w-0 bg-card px-4 py-3"><div className="flex items-center justify-between gap-2"><p className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{item.label}</p>{Icon && <span className="rounded-md bg-muted p-1.5 text-muted-foreground"><Icon size={13} /></span>}</div><p className="mt-1.5 text-[22px] font-semibold leading-none tracking-tight text-foreground">{item.value}</p>{item.hint && <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.hint}</p>}</div> })}</div></Card>) }


const sourceHints = {
  CSV_UPLOAD: 'Bulk feedback imported from a CSV file with detected column mapping.',
  EXCEL_UPLOAD: 'Spreadsheet imports for teams that collect feedback in Excel.',
  MANUAL: 'Records added through the product feedback explorer.',
  WEB_FORM: 'Public form submissions using the product public key.',
  REST_API: 'Programmatic ingestion from your own services.',
  PLAY_STORE: 'App-store review imports collected as CSV.',
  SURVEY: 'Survey exports collected as CSV or entered manually.',
  SOCIAL_MEDIA: 'Social mentions imported as a file after export.',
  SAMPLE_DATASET: 'Labelled synthetic sample data used by the demo workspace.',
  OTHER: 'Any additional channel mapped manually.',
}

export default function DataSourcesPage() {
  const { data, loading, error, reload } = useAsync(async () => {
    const [sources, overview] = await Promise.all([api.get('/sources'), api.get('/sources/overview')])
    return { sources: sources.data, overview: overview.data }
  }, [])

  if (loading && !data) return <Loading label="Loading data sources…" full />
  if (error) return <ErrorState error={error} onRetry={reload} />

  const { sources, overview } = data
  const mostUsed = [...sources].sort((a, b) => b.feedbackCount - a.feedbackCount)[0]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Data sources"
        title="Feedback channels"
        description="The platform maintains a catalog of feedback channels. Counts are computed from the feedback actually stored against each source type."
        actions={
          <>
            <Link to="/imports">
              <Button variant="secondary" size="sm">
                <Upload size={14} /> Import feedback
              </Button>
            </Link>
            <Button variant="secondary" size="sm" onClick={reload}>
              <RefreshCw size={14} /> Refresh
            </Button>
          </>
        }
      />

      <MetricStrip
        items={[
          { label: 'Catalogued sources', value: formatNumber(overview.totalSources), hint: 'Built-in channel definitions', icon: Database, tone: 'brand' },
          { label: 'Active sources', value: formatNumber(overview.activeSources), hint: 'Accepting new feedback', icon: Activity, tone: 'green' },
          { label: 'Stored feedback', value: formatNumber(overview.totalFeedback), hint: 'Across every source type', icon: Inbox, tone: 'violet' },
          {
            label: 'Top channel',
            value: mostUsed.feedbackCount ? titleCase(mostUsed.type) : '—',
            hint: mostUsed.feedbackCount ? `${formatNumber(mostUsed.feedbackCount)} records` : 'No feedback imported yet',
            icon: Workflow,
            tone: 'amber',
          },
        ]}
        columns={4}
      />

      <Alert tone="blue" title="How source counts work">
        A source is a <strong>channel definition</strong>, not a live third-party connection. Importing a CSV tagged as{' '}
        <code className="rounded bg-sky-100 px-1 text-[11px]">CSV_UPLOAD</code> increments the count for that source. The
        platform does not claim to poll Google Play, social networks or survey tools; those channels are populated via
        exports and the public form.
      </Alert>

      <Panel
        icon={Database}
        title="Feedback channels"
        description="Channel definitions with real stored-feedback counts"
        action={<StatusBadge tone="slate">{formatNumber(sources.length)} sources</StatusBadge>}
        bodyClassName="divide-y divide-slate-100"
      >
        {sources.length === 0 ? (
          <CompactEmpty icon={Database}>The source catalog is seeded on startup. Restart the backend if this list is empty unexpectedly.</CompactEmpty>
        ) : (
          sources.map((source) => (
            <div key={source.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <Database size={14} />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{source.name}</p>
                    <StatusBadge tone={source.active ? 'green' : 'slate'}>{source.active ? 'Active' : 'Inactive'}</StatusBadge>
                    <span className="font-mono text-[10px] text-slate-400">{source.type}</span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{sourceHints[source.type] || source.description}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-4 pl-9 sm:pl-0">
                <div className="text-right">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{formatNumber(source.feedbackCount)}</p>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">feedback</p>
                </div>
                <div className="w-28 text-right">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {source.lastIngestedAt ? relativeTime(source.lastIngestedAt) : '—'}
                  </p>
                  <p className="text-[10px] text-slate-400" title={source.lastIngestedAt ? formatDate(source.lastIngestedAt, true) : ''}>
                    last ingest
                  </p>
                </div>
              </div>
            </div>
          ))
        )}
      </Panel>

      <Panel
        icon={Workflow}
        title="Adding feedback from any channel"
        description="Every ingestion path writes to the same feedback table and triggers the same analysis pipeline."
      >
        <div className="grid gap-3 p-4 sm:grid-cols-3">
          {[
            { title: 'File import', body: 'Upload CSV or Excel, preview the detected mapping, then import with duplicate detection.', to: '/imports', icon: Upload },
            { title: 'Public web form', body: 'Enable the form per product and share its public URL. No authentication is required for submissions.', to: '/products', icon: Workflow },
            { title: 'REST API', body: 'POST feedback with a product-scoped token through the documented ingestion endpoint.', to: '/settings', icon: Database },
          ].map((item) => (
            <Link key={item.title} to={item.to} className="rounded-md border border-slate-200 dark:border-slate-800 p-3 transition-colors hover:border-brand-300 hover:bg-brand-50/30">
              <item.icon size={16} className="text-brand-600" />
              <p className="mt-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">{item.title}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{item.body}</p>
            </Link>
          ))}
        </div>
      </Panel>
    </div>
  )
}