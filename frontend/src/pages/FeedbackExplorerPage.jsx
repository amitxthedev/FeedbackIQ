import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Filter, MessageSquare, Plus, RefreshCw, Search, Upload, X } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { api, errorMessage } from '../lib/api'
import { formatDate, relativeTime, sentimentTone, titleCase } from '../lib/format'
import { useAsync, useDebounced } from '../lib/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Alert } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Loader2, AlertTriangle } from 'lucide-react'

const badgeTone = { green:'border-emerald-500/20 bg-emerald-500/10 text-emerald-300', red:'border-rose-500/20 bg-rose-500/10 text-rose-300', amber:'border-amber-500/20 bg-amber-500/10 text-amber-300', blue:'border-sky-500/20 bg-sky-500/10 text-sky-300', violet:'border-violet-500/20 bg-violet-500/10 text-violet-300', slate:'border-white/10 bg-white/[0.05] text-[#B3B3B3]' }
function StatusBadge({ tone='slate', className='', children }) { return <Badge variant="outline" className={(badgeTone[tone]||badgeTone.slate) + ' ' + (className||'')}>{children}</Badge> }
function Select({ className='', children, ...props }) { return <select className={'h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ' + (className||'')} {...props}>{children}</select> }
function Field({ label, hint, children, required=false }) { return <label className="block space-y-1.5"><span className="block text-xs font-medium text-muted-foreground">{label}{required && <span className="ml-1 text-rose-400">*</span>}</span>{children}{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</label> }
function PageHeader({ eyebrow, title, description, actions }) { return (<div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0">{eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>{description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</div>) }
function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><AlertTriangle size={22} className="text-rose-400" /><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }
function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
      <div className="rounded-2xl bg-muted p-3 text-muted-foreground">{Icon ? <Icon size={22} /> : null}</div>
      <div>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {description && <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted-foreground">{description}</p>}
      </div>
      {action ? <div>{action}</div> : null}
    </div>
  )
}
function Pagination({ page, totalPages, onChange, totalElements }) { if (!totalPages) return null; return (<div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground"><span>Page {page + 1} of {totalPages}{totalElements !== undefined ? ' | ' + totalElements + ' records' : ''}</span><div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={page === 0} onClick={() => onChange(page - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => onChange(page + 1)}>Next</Button></div></div>) }
function Modal({ open, onClose, title, description, children, footer }) { return (<Dialog open={open} onOpenChange={(v)=>{ if(!v) onClose(); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader><div>{children}</div>{footer && <DialogFooter>{footer}</DialogFooter>}</DialogContent></Dialog>) }

const sentiments = ['POSITIVE', 'NEGATIVE', 'NEUTRAL']
const categories = ['UI_UX', 'PERFORMANCE', 'PRICING', 'AUTHENTICATION', 'PAYMENT', 'SECURITY', 'BUG_REPORT', 'CUSTOMER_SUPPORT', 'FEATURE_REQUEST', 'OTHER']
const sourceTypes = ['CSV_UPLOAD', 'EXCEL_UPLOAD', 'MANUAL', 'WEB_FORM', 'REST_API', 'PLAY_STORE', 'SURVEY', 'SOCIAL_MEDIA', 'SAMPLE_DATASET', 'OTHER']
const urgencies = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']
const sortOptions = [
  ['newest', 'Newest first'],
  ['oldest', 'Oldest first'],
]

const emptyForm = { text: '', authorName: '', authorEmail: '', rating: 3 }

export default function FeedbackExplorerPage() {
  const { productId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState({ sentiment: '', category: '', sourceType: '', priority: '', analyzed: '' })
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(0)
  const [showFilters, setShowFilters] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const debouncedQ = useDebounced(q)

  const { data, loading, error, reload } = useAsync(async () => {
    const response = await api.get(`/products/${productId}/feedback`, {
      params: {
        q: debouncedQ || undefined,
        sentiment: filters.sentiment || undefined,
        category: filters.category || undefined,
        sourceType: filters.sourceType || undefined,
        priority: filters.priority || undefined,
        analyzed: filters.analyzed === '' ? undefined : filters.analyzed === 'true',
        sort,
        page,
        size: 10,
      },
    })
    return response.data
  }, [productId, debouncedQ, filters, sort, page])

  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      const { data: created } = await api.post(`/products/${productId}/feedback`, {
        text: form.text,
        authorName: form.authorName || undefined,
        authorEmail: form.authorEmail || undefined,
        rating: Number(form.rating),
        sourceType: 'MANUAL',
      })
      toast.success('Feedback added. It is queued for analysis if auto-analysis is enabled.')
      setAddOpen(false)
      setForm(emptyForm)
      reload()
      if (created.id) navigate(`/feedback/${created.id}`)
    } catch (err) {
      setFormError(errorMessage(err, 'Unable to add feedback.'))
    } finally {
      setSaving(false)
    }
  }

  const activeFilterCount = Object.values(filters).filter(Boolean).length
  const clearFilters = () => {
    setFilters({ sentiment: '', category: '', sourceType: '', priority: '', analyzed: '' })
    setQ('')
    setPage(0)
  }

  const update = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }))
    setPage(0)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Feedback explorer"
        title="Customer feedback"
        description="Search, filter and triage every feedback record stored for this product."
        actions={
          <>
            <Link to="/imports">
              <Button variant="secondary" size="md"><Upload size={15} /> Import</Button>
            </Link>
            <Button onClick={() => setAddOpen(true)}><Plus size={15} /> Add feedback</Button>
          </>
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Search feedback text, author, summary or topic"
              value={q}
              onChange={(event) => {
                setQ(event.target.value)
                setPage(0)
              }}
            />
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => setShowFilters((value) => !value)}>
              <Filter size={15} /> Filters
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">{activeFilterCount}</span>
              )}
            </Button>
            <Select value={sort} onChange={(event) => setSort(event.target.value)} className="w-40">
              {sortOptions.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </Select>
            <Button variant="secondary" onClick={reload}><RefreshCw size={15} /></Button>
          </div>
        </div>

        {showFilters && (
          <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-5">
            <Field label="Sentiment">
              <Select value={filters.sentiment} onChange={(e) => update('sentiment', e.target.value)}>
                <option value="">Any sentiment</option>
                {sentiments.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </Select>
            </Field>
            <Field label="Category">
              <Select value={filters.category} onChange={(e) => update('category', e.target.value)}>
                <option value="">Any category</option>
                {categories.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </Select>
            </Field>
            <Field label="Source">
              <Select value={filters.sourceType} onChange={(e) => update('sourceType', e.target.value)}>
                <option value="">Any source</option>
                {sourceTypes.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </Select>
            </Field>
            <Field label="Urgency">
              <Select value={filters.priority} onChange={(e) => update('priority', e.target.value)}>
                <option value="">Any urgency</option>
                {urgencies.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
              </Select>
            </Field>
            <Field label="Analysis">
              <Select value={filters.analyzed} onChange={(e) => update('analyzed', e.target.value)}>
                <option value="">Any status</option>
                <option value="true">Analysed</option>
                <option value="false">Pending analysis</option>
              </Select>
            </Field>
          </div>
        )}
        {(activeFilterCount > 0 || q) && (
          <button type="button" onClick={clearFilters} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:text-slate-300">
            <X size={12} /> Clear all filters
          </button>
        )}
      </Card>

      {loading && !data ? (
        <Loading label="Loading feedback…" />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.content.length ? (
        <Card>
          <EmptyState
            icon={MessageSquare}
            title="No feedback matches these filters"
            description={activeFilterCount || q ? 'Try widening your filters or clearing the search.' : 'Import a file or add feedback manually to start building this workspace.'}
            action={<Button onClick={() => setAddOpen(true)}><Plus size={15} /> Add feedback</Button>}
          />
        </Card>
      ) : (
        <Card>
          <div className="hidden grid-cols-12 gap-3 border-b border-slate-200 dark:border-slate-800 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 lg:grid">
            <span className="col-span-5">Feedback</span>
            <span className="col-span-2">Sentiment</span>
            <span className="col-span-2">Category</span>
            <span className="col-span-2">Source</span>
            <span className="col-span-1 text-right">When</span>
          </div>
          <div className="divide-y divide-slate-100">
            {data?.content.map((item) => (
              <Link key={item.id} to={`/feedback/${item.id}`} className="block px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/60 dark:bg-slate-950/40">
                <div className="grid gap-2 lg:grid-cols-12 lg:items-center lg:gap-3">
                  <div className="lg:col-span-5">
                    <p className="line-clamp-2 text-sm font-medium text-slate-800 dark:text-slate-200">{item.originalText}</p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {item.authorName || 'Anonymous'}
                      {item.rating ? ` · ${item.rating}★` : ''}
                      {item.summary ? ` · ${item.summary}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 lg:col-span-2">
                    {item.sentiment ? (
                      <StatusBadge tone={sentimentTone[item.sentiment]}>{titleCase(item.sentiment)}</StatusBadge>
                    ) : (
                      <StatusBadge tone="amber">Pending</StatusBadge>
                    )}
                    {item.urgency && ['HIGH', 'CRITICAL'].includes(item.urgency) && (
                      <StatusBadge tone="red">{titleCase(item.urgency)}</StatusBadge>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 lg:col-span-2">
                    {item.category ? titleCase(item.category) : '—'}
                    {item.topic ? <span className="block text-[11px] text-slate-400">{item.topic}</span> : null}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 lg:col-span-2">{titleCase(item.source)}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 lg:col-span-1 lg:text-right" title={formatDate(item.submittedAt, true)}>
                    {relativeTime(item.submittedAt)}
                  </div>
                </div>
              </Link>
            ))}
          </div>
          <Pagination page={data?.page} totalPages={data?.totalPages} totalElements={data?.totalElements} onChange={setPage} />
        </Card>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add feedback manually"
        description="Stored with the MANUAL source and analysed with the configured provider."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" form="add-feedback-form" loading={saving}>Save feedback</Button>
          </>
        }
      >
        <form id="add-feedback-form" onSubmit={submit} className="space-y-4">
          {formError && <Alert tone="red">{formError}</Alert>}
          <Field label="Feedback text" hint="Between 3 and 5000 characters.">
            <Textarea required minLength={3} maxLength={5000} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="Describe the customer's feedback…" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Author name">
              <Input maxLength={150} value={form.authorName} onChange={(e) => setForm({ ...form, authorName: e.target.value })} placeholder="Optional" />
            </Field>
            <Field label="Author email">
              <Input type="email" maxLength={200} value={form.authorEmail} onChange={(e) => setForm({ ...form, authorEmail: e.target.value })} placeholder="Optional" />
            </Field>
          </div>
          <Field label="Rating">
            <Select value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })}>
              {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} star{value === 1 ? '' : 's'}</option>)}
            </Select>
          </Field>
        </form>
      </Modal>
    </div>
  )
}