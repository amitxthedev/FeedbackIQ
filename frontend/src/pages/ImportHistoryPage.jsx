import { Link } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Download, FileSpreadsheet, FileText, History, RefreshCw, Upload, X } from 'lucide-react'
import { useProducts } from '../context/ProductContext'
import { useToast } from '../context/ToastContext'
import { api, errorMessage, openEventStream } from '../lib/api'
import { formatDate, formatNumber, relativeTime, statusTone, titleCase } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Loader2, AlertTriangle } from 'lucide-react'

const badgeTone = { green:'border-emerald-500/20 bg-emerald-500/10 text-emerald-300', red:'border-rose-500/20 bg-rose-500/10 text-rose-300', amber:'border-amber-500/20 bg-amber-500/10 text-amber-300', blue:'border-sky-500/20 bg-sky-500/10 text-sky-300', violet:'border-violet-500/20 bg-violet-500/10 text-violet-300', slate:'border-white/10 bg-white/[0.05] text-[#B3B3B3]' }
function StatusBadge({ tone='slate', className='', children }) { return <Badge variant="outline" className={(badgeTone[tone]||badgeTone.slate) + ' ' + (className||'')}>{children}</Badge> }
function Select({ className='', children, ...props }) { return <select className={'h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ' + (className||'')} {...props}>{children}</select> }
function Field({ label, hint, children, required=false }) { return <label className="block space-y-1.5"><span className="block text-xs font-medium text-muted-foreground">{label}{required && <span className="ml-1 text-rose-400">*</span>}</span>{children}{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</label> }
function PageHeader({ eyebrow, title, description, actions, meta }) { return (<div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0">{eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>{description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}{meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</div>) }
function SectionTitle({ title, description, actions }) { return (<div className="flex items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-foreground">{title}</h2>{description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}</div>{actions}</div>) }
function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><AlertTriangle size={22} className="text-rose-400" /><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }
function EmptyState({ icon: Icon, title, description, action }) { return (<div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center"><div className="rounded-2xl bg-muted p-3 text-muted-foreground">{Icon ? <Icon size={22} /> : null}</div><div><p className="text-sm font-semibold text-foreground">{title}</p>{description && <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted-foreground">{description}</p>}</div>{action ? <div>{action}</div> : null}</div>) }
function Modal({ open, onClose, title, description, children, footer }) { return (<Dialog open={open} onOpenChange={(v)=>{ if(!v) onClose(); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader><div>{children}</div>{footer && <DialogFooter>{footer}</DialogFooter>}</DialogContent></Dialog>) }
function Pagination({ page, totalPages, onChange, totalElements }) { if (!totalPages) return null; return (<div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground"><span>Page {page + 1} of {totalPages}{totalElements !== undefined ? ' | ' + totalElements + ' records' : ''}</span><div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={page === 0} onClick={() => onChange(page - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => onChange(page + 1)}>Next</Button></div></div>) }
function MetricStrip({ items = [], columns = 4, className = '' }) { const grids = {2:'grid-cols-1 sm:grid-cols-2',3:'grid-cols-1 sm:grid-cols-3',4:'grid-cols-2 xl:grid-cols-4'}; return (<Card className={className}><div className={'grid gap-px bg-border ' + (grids[columns]||grids[4])}>{items.map((item)=>{ const Icon=item.icon; return <div key={item.label} className="min-w-0 bg-card px-4 py-3"><div className="flex items-center justify-between gap-2"><p className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{item.label}</p>{Icon && <span className="rounded-md bg-muted p-1.5 text-muted-foreground"><Icon size={13} /></span>}</div><p className="mt-1.5 text-[22px] font-semibold leading-none tracking-tight text-foreground">{item.value}</p>{item.hint && <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.hint}</p>}</div> })}</div></Card>) }


const acceptedExtensions = '.csv,.xlsx,.xls'
const sourceChoices = [
  ['CSV_UPLOAD', 'CSV upload'],
  ['EXCEL_UPLOAD', 'Excel upload'],
  ['PLAY_STORE', 'Play Store export'],
  ['SURVEY', 'Survey export'],
  ['SOCIAL_MEDIA', 'Social media export'],
  ['OTHER', 'Other'],
]

export default function ImportHistoryPage() {
  const { activeProduct } = useProducts()
  const productId = activeProduct?.id
  const toast = useToast()
  const inputRef = useRef(null)
  const progressKeyRef = useRef(null)
  const [page, setPage] = useState(0)
  const [file, setFile] = useState(null)
  const [sourceType, setSourceType] = useState('CSV_UPLOAD')
  const [preview, setPreview] = useState(null)
  const [previewing, setPreviewing] = useState(false)
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null)
  const [resultOpen, setResultOpen] = useState(false)
  const [dragging, setDragging] = useState(false)

  // Live row-by-row progress from the backend during an import. Events are matched to
  // this tab via a per-import progressKey so two tabs cannot overwrite each other.
  useEffect(() => {
    let disposed = false
    let close = () => {}
    openEventStream({
      onEvent: (evt) => {
        if (!evt || evt.type !== 'import.progress') return
        if (!progressKeyRef.current || evt.progressKey !== progressKeyRef.current) return
        if (evt.phase === 'failed') return
        setProgress((prev) => {
          // Once the HTTP response has marked this import done, ignore any late events.
          if (prev?.phase === 'done') return prev
          return {
            phase: evt.phase === 'completed' ? 'done' : 'processing',
            uploadPercent: 100,
            processed: evt.processed ?? 0,
            total: evt.total ?? prev?.total ?? 0,
            imported: evt.imported ?? 0,
            duplicates: evt.duplicates ?? 0,
            failed: evt.failed ?? 0,
            percent: evt.phase === 'completed' ? 100 : evt.percent ?? prev?.percent ?? 0,
          }
        })
      },
    })
      .then((fn) => {
        if (disposed) fn()
        else close = fn
      })
      .catch(() => {})
    return () => {
      disposed = true
      close()
    }
  }, [])

  const { data, loading, error, reload } = useAsync(async () => {
    if (!productId) return null
    const response = await api.get(`/products/${productId}/ingest/jobs`, { params: { page, size: 12 } })
    return response.data
  }, [productId, page])

  useEffect(() => {
    setFile(null)
    setPreview(null)
    setResult(null)
    setProgress(null)
    progressKeyRef.current = null
  }, [productId])

  const pickFile = (selected) => {
    if (!selected || importing) return
    setFile(selected)
    setPreview(null)
    setResult(null)
    setProgress(null)
    progressKeyRef.current = null
    const extension = selected.name.slice(selected.name.lastIndexOf('.')).toLowerCase()
    if (extension === '.xlsx' || extension === '.xls') setSourceType('EXCEL_UPLOAD')
    else setSourceType('CSV_UPLOAD')
    runPreview(selected)
  }

  const runPreview = async (selected = file) => {
    if (!selected) return
    setPreviewing(true)
    try {
      const formData = new FormData()
      formData.append('file', selected)
      const { data: previewData } = await api.post('/ingest/preview', formData)
      setPreview(previewData)
    } catch (err) {
      toast.error(errorMessage(err, 'Unable to preview this file.'))
      setPreview(null)
    } finally {
      setPreviewing(false)
    }
  }

  const runImport = async () => {
    if (!file || !productId) return
    const progressKey =
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' && crypto.randomUUID()) ||
      `import-${Date.now()}-${Math.random().toString(16).slice(2)}`
    progressKeyRef.current = progressKey
    setImporting(true)
    setProgress({
      phase: 'uploading',
      uploadPercent: 0,
      processed: 0,
      total: preview?.rowCount || 0,
      imported: 0,
      duplicates: 0,
      failed: 0,
      percent: 0,
    })
    try {
      const formData = new FormData()
      formData.append('file', file)
      const { data: imported } = await api.post(`/products/${productId}/ingest/file`, formData, {
        params: { sourceType, progressKey },
        // Large imports legitimately take longer than the global 30s timeout.
        timeout: 300000,
        onUploadProgress: (event) => {
          if (!event.total) return
          const uploadPercent = Math.min(100, Math.round((event.loaded / event.total) * 100))
          setProgress((prev) => (prev ? { ...prev, uploadPercent } : prev))
        },
      })
      setProgress({
        phase: 'done',
        uploadPercent: 100,
        processed: imported.totalRecords,
        total: imported.totalRecords,
        imported: imported.successCount,
        duplicates: imported.duplicateCount,
        failed: imported.failureCount,
        percent: 100,
      })
      setResult(imported)
      setResultOpen(true)
      toast.success(
        `Import finished: ${formatNumber(imported.successCount)} imported, ${formatNumber(imported.duplicateCount)} duplicates, ${formatNumber(imported.failureCount)} failed.`,
      )
      setFile(null)
      setPreview(null)
      if (inputRef.current) inputRef.current.value = ''
      setPage(0)
      reload()
    } catch (err) {
      progressKeyRef.current = null
      setProgress(null)
      if (err?.response?.status === 409 && err?.response?.data?.code === 'IMPORT_IN_PROGRESS') {
        toast.error('An import is already running for this product. Wait for it to finish before retrying.')
      } else if (err?.code === 'ECONNABORTED' || /timeout/i.test(err?.message || '')) {
        toast.error('The import is still running on the server. Wait a minute, refresh the import history, then check the result before retrying.')
      } else {
        toast.error(errorMessage(err, 'The import failed. No records were silently dropped — check the file and retry.'))
      }
    } finally {
      setImporting(false)
    }
  }

  const progressPercent = !progress
    ? 0
    : progress.phase === 'uploading'
      ? progress.uploadPercent || 0
      : progress.phase === 'done'
        ? 100
        : progress.total > 0
          ? Math.round((progress.processed / progress.total) * 100)
          : progress.percent || 0

  const progressLabel = !progress
    ? ''
    : progress.phase === 'uploading'
      ? `Uploading file… ${progress.uploadPercent || 0}%`
      : progress.phase === 'done'
        ? 'Import complete'
        : `Processing rows… ${formatNumber(progress.processed)} / ${formatNumber(progress.total)}`

  const clear = () => {
    if (importing) return
    setFile(null)
    setPreview(null)
    setProgress(null)
    progressKeyRef.current = null
    if (inputRef.current) inputRef.current.value = ''
  }

  const onDrop = (event) => {
    event.preventDefault()
    setDragging(false)
    if (importing) return
    const dropped = event.dataTransfer.files[0]
    if (dropped) pickFile(dropped)
  }

  const jobs = data?.content || []
  const totalSuccess = jobs.reduce((sum, job) => sum + job.successCount, 0)
  const totalFailed = jobs.reduce((sum, job) => sum + job.failureCount, 0)
  const totalDuplicates = jobs.reduce((sum, job) => sum + job.duplicateCount, 0)

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Import history"
        title="Ingest feedback"
        description="Upload a CSV or Excel export, review the detected column mapping before committing, then track every import job. Duplicate detection runs against existing feedback."
        actions={
          <Button variant="secondary" size="sm" onClick={reload}>
            <RefreshCw size={14} /> Refresh
          </Button>
        }
      />

      <MetricStrip
        items={[
          { label: 'Imported in this view', value: formatNumber(totalSuccess), hint: 'Successful rows on the current page', icon: CheckCircle2, tone: 'green' },
          { label: 'Duplicates skipped', value: formatNumber(totalDuplicates), hint: 'Matched existing feedback', icon: History, tone: 'amber' },
          { label: 'Rows failed', value: formatNumber(totalFailed), hint: 'Row-level validation errors', icon: X, tone: 'red' },
        ]}
        columns={3}
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-4 xl:col-span-2">
          <SectionTitle title="Upload a file" description="CSV or Excel. The first row must contain column headers." />

          <div
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`mt-4 rounded-lg border-2 border-dashed px-5 py-8 text-center transition ${
              dragging ? 'border-brand-400 bg-brand-50/60' : 'border-slate-300 bg-slate-50 dark:bg-slate-950/40/60'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept={acceptedExtensions}
              className="hidden"
              onChange={(event) => pickFile(event.target.files[0])}
            />
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-white dark:bg-slate-900 text-brand-600 shadow-sm">
              <Upload size={22} />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
              {file ? file.name : 'Drop a feedback export here'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {file
                ? `${(file.size / 1024).toFixed(1)} KB · ${preview ? `${formatNumber(preview.rowCount)} data rows detected` : 'preview pending'}`
                : 'CSV, XLSX or XLS · columns are auto-mapped by name'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => inputRef.current.click()} disabled={importing}>
                <FileText size={14} /> Choose file
              </Button>
              {file && (
                <Button variant="ghost" size="sm" onClick={clear} disabled={importing}>
                  <X size={14} /> Remove
                </Button>
              )}
            </div>
            <p className="mt-3 text-[10px] text-slate-400">
              Expected columns: text, author, email, rating, date, external id. Alternative header names are detected.
            </p>
          </div>

          {progress && (importing || progress.phase === 'done') && (
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span className="flex items-center gap-1.5">
                  {progress.phase === 'done' ? (
                    <CheckCircle2 size={14} className="text-emerald-500" />
                  ) : (
                    <RefreshCw size={14} className="animate-spin text-brand-500" />
                  )}
                  {progressLabel}
                </span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">{progressPercent}%</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${progress.phase === 'done' ? 'bg-emerald-500' : 'bg-brand-500'}`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="tabular-nums">
                  {formatNumber(progress.processed)} / {formatNumber(progress.total || 0)} rows
                </span>
                <span className="text-emerald-600">{formatNumber(progress.imported)} imported</span>
                <span className="text-amber-600">{formatNumber(progress.duplicates)} duplicates</span>
                <span className="text-rose-600">{formatNumber(progress.failed)} failed</span>
              </div>
            </div>
          )}

          {previewing && <Loading label="Previewing file…" />}

          {preview && (
            <div className="mt-5 space-y-4">
              <div className="rounded-md border border-slate-200 dark:border-slate-800 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Detected mapping</p>
                  <StatusBadge tone="blue">{formatNumber(preview.rowCount)} rows</StatusBadge>
                </div>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {Object.entries(preview.detectedMapping || {}).map(([field, header]) => (
                    <div key={field} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-950/40 px-2.5 py-1.5">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">{titleCase(field)}</span>
                      <span className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">{header || 'not mapped'}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/40 text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <tr>
                      {(preview.headers || []).map((header) => (
                        <th key={header} className="px-3 py-2 font-bold">{header}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(preview.sampleRows || []).slice(0, 5).map((row, index) => (
                      <tr key={index}>
                        {(preview.headers || []).map((header) => (
                          <td key={header} className="max-w-[220px] truncate px-3 py-2 text-slate-600 dark:text-slate-400">
                            {row[header] || '-'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-end gap-3">
                <Field label="Tag this import as" className="w-52">
                  <Select value={sourceType} onChange={(event) => setSourceType(event.target.value)}>
                    {sourceChoices.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </Select>
                </Field>
                <Button loading={importing} onClick={runImport}>
                  <Upload size={15} /> Import {formatNumber(preview.rowCount)} rows
                </Button>
                <Button variant="secondary" onClick={() => runPreview()} loading={previewing}>
                  Re-preview
                </Button>
              </div>
            </div>
          )}
        </Card>

        <Card className="self-start p-4">
          <SectionTitle title="Import rules" description="What happens to each row" />
          <ul className="mt-3 space-y-2.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
            <li className="flex gap-2"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-500" /> Valid rows are stored and queued for analysis when auto-analysis is enabled.</li>
            <li className="flex gap-2"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-500" /> Exact text matches against existing feedback are counted as duplicates and skipped.</li>
            <li className="flex gap-2"><X size={14} className="mt-0.5 shrink-0 text-rose-500" /> Invalid rows are rejected with a row number and reason — never silently discarded.</li>
            <li className="flex gap-2"><FileSpreadsheet size={14} className="mt-0.5 shrink-0 text-sky-500" /> The import summary is stored as an ingestion job and appears in the history below.</li>
          </ul>
          <div className="mt-3 rounded-md bg-slate-50 dark:bg-slate-950/40 px-3 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
            Maximum upload size and accepted formats are enforced by the backend. The bundled sample dataset lives in{' '}
            <span className="font-mono text-[10px]">sample-data/feedback-sample.csv</span>.
          </div>
          <Link to="/sources" className="mt-3 inline-block text-xs font-semibold text-brand-600 hover:text-brand-700">
            View all data sources →
          </Link>
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <SectionTitle title="Previous imports" description="Every upload job for this product" />
          <StatusBadge tone="slate">{formatNumber(data?.totalElements || 0)} jobs</StatusBadge>
        </div>
        {loading && !data ? (
          <Loading label="Loading import history…" />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : jobs.length === 0 ? (
          <EmptyState icon={History} title="No imports yet" description="Upload a feedback export above to create the first ingestion job." />
        ) : (
          <>
            <div className="divide-y divide-slate-100">
              {jobs.map((job) => (
                <div key={job.id} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                        <FileSpreadsheet size={15} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-200">{job.fileName || `Job #${job.id}`}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {titleCase(job.sourceType)} · {job.createdBy || 'system'} · {relativeTime(job.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={statusTone[job.status] || 'slate'}>{titleCase(job.status)}</StatusBadge>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">{formatNumber(job.totalRecords)} rows</span>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="text-emerald-600">{formatNumber(job.successCount)} imported</span>
                    <span className="text-amber-600">{formatNumber(job.duplicateCount)} duplicates</span>
                    <span className="text-rose-600">{formatNumber(job.failureCount)} failed</span>
                    <span>started {formatDate(job.startedAt, true)}</span>
                    {job.completedAt && <span>finished {formatDate(job.completedAt, true)}</span>}
                  </div>
                  {job.message && <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{job.message}</p>}
                </div>
              ))}
            </div>
            <Pagination page={data?.page} totalPages={data?.totalPages} totalElements={data?.totalElements} onChange={setPage} />
          </>
        )}
      </Card>

      <Modal
        open={resultOpen}
        onClose={() => setResultOpen(false)}
        title="Import summary"
        description={result ? `${result.fileName || 'Upload'} · ${result.status}` : ''}
        size="lg"
        footer={<Button onClick={() => setResultOpen(false)}>Close</Button>}
      >
        {result && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['Total rows', result.totalRecords, 'slate'],
                ['Imported', result.successCount, 'green'],
                ['Duplicates', result.duplicateCount, 'amber'],
                ['Failed', result.failureCount, 'red'],
              ].map(([label, value, tone]) => (
                <div key={label} className={`rounded-lg px-3 py-2 ${tone === 'green' ? 'bg-emerald-50' : tone === 'amber' ? 'bg-amber-50' : tone === 'red' ? 'bg-rose-50' : 'bg-slate-50 dark:bg-slate-950/40'}`}>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
                  <p className="text-lg font-bold text-slate-800 dark:text-slate-200">{formatNumber(value)}</p>
                </div>
              ))}
            </div>
            <div className="rounded-md bg-slate-50 dark:bg-slate-950/40 px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
              <p className="flex items-center gap-1.5"><Download size={12} /> {result.message}</p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Queued for analysis: {formatNumber(result.queuedForAnalysis)} records.</p>
            </div>
            {result.errors.length > 0 && (
              <div>
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Row errors</p>
                <div className="max-h-56 space-y-1 overflow-y-auto">
                  {result.errors.map((rowError) => (
                    <p key={`${rowError.row}-${rowError.message}`} className="rounded bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                      Row {rowError.row}: {rowError.message}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Alert tone="amber" title="Sample data is synthetic">
        If you import the bundled <span className="font-mono text-[11px]">feedback-sample.csv</span>, treat the result as
        synthetic test data. Do not present it as real customer feedback in reports or demos.
      </Alert>
    </div>
  )
}