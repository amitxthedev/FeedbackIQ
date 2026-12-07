import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, Sparkles, Loader2, AlertTriangle, Pencil, Wand2, Trash2, BrainCircuit, Clock } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { api, errorMessage } from '../lib/api'
import { formatDate, formatPercent, sentimentTone, titleCase } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Alert } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'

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

const sentiments = ['POSITIVE', 'NEGATIVE', 'NEUTRAL']
const categories = ['UI_UX', 'PERFORMANCE', 'PRICING', 'AUTHENTICATION', 'PAYMENT', 'SECURITY', 'BUG_REPORT', 'CUSTOMER_SUPPORT', 'FEATURE_REQUEST', 'OTHER']
const severities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']
const urgencies = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']

export default function FeedbackDetailPage() {
  const { feedbackId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [formError, setFormError] = useState('')

  const { data, loading, error, reload } = useAsync(async () => {
    const response = await api.get(`/feedback/${feedbackId}`)
    return response.data
  }, [feedbackId])

  const openEdit = () => {
    const fb = data?.feedback
    if (!fb) return
    setForm({
      sentiment: fb.sentiment || 'NEUTRAL',
      category: fb.category || 'OTHER',
      severity: fb.severity || '',
      urgency: fb.urgency || '',
      summary: fb.summary || '',
    })
    setFormError('')
    setEditOpen(true)
  }

  const save = async (event) => {
    event.preventDefault()
    if (!form) return
    setSaving(true)
    setFormError('')
    try {
      await api.put(`/feedback/${feedbackId}/classification`, {
        ...form,
        severity: form.severity || null,
        urgency: form.urgency || null,
        summary: form.summary || null,
      })
      toast.success('Classification updated.')
      setEditOpen(false)
      reload()
    } catch (err) {
      setFormError(errorMessage(err, 'Unable to update the classification.'))
    } finally {
      setSaving(false)
    }
  }

  const analyze = async () => {
    setAnalyzing(true)
    try {
      const response = await api.post(`/feedback/${feedbackId}/analyze`)
      toast.success(response.data?.message || 'Analysis completed.')
      reload()
    } catch (err) {
      toast.error(errorMessage(err, 'The analysis provider failed. The failure was recorded.'))
      reload()
    } finally {
      setAnalyzing(false)
    }
  }

  const remove = async () => {
    setDeleting(true)
    try {
      await api.delete(`/feedback/${feedbackId}`)
      toast.success('Feedback deleted.')
      navigate('/dashboard')
    } catch (err) {
      toast.error(errorMessage(err, 'Unable to delete the feedback.'))
    } finally {
      setDeleting(false)
    }
  }

  if (loading) return <Loading label="Loading feedback record…" full />
  if (error) return <ErrorState error={error} onRetry={reload} />

  const { feedback, analyses, similarFeedback } = data
  if (!feedback) return null

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Feedback detail"
        title={`Feedback #${feedback.id}`}
        description={`${feedback.productName} · received ${formatDate(feedback.submittedAt, true)}`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => navigate(-1)}>
              <ArrowLeft size={14} /> Back
            </Button>
            <Button variant="secondary" size="sm" onClick={openEdit}>
              <Pencil size={14} /> Override classification
            </Button>
            <Button size="sm" loading={analyzing} onClick={analyze}>
              <Wand2 size={14} /> Re-analyse
            </Button>
            <Button variant="ghost" size="sm" className="text-black" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={14} />
            </Button>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-2">
              {feedback.sentiment ? (
                <StatusBadge tone={sentimentTone[feedback.sentiment]}>{titleCase(feedback.sentiment)}</StatusBadge>
              ) : (
                <StatusBadge tone="amber">Not analysed</StatusBadge>
              )}
              {feedback.category && <StatusBadge tone="blue">{titleCase(feedback.category)}</StatusBadge>}
              {feedback.urgency && <StatusBadge tone={feedback.urgency === 'CRITICAL' || feedback.urgency === 'HIGH' ? 'red' : 'slate'}>{titleCase(feedback.urgency)} urgency</StatusBadge>}
              {feedback.severity && <StatusBadge tone="amber">{titleCase(feedback.severity)} severity</StatusBadge>}
              <StatusBadge tone="slate">{titleCase(feedback.status)}</StatusBadge>
              {feedback.analysisProvider && <StatusBadge tone="violet">{titleCase(feedback.analysisProvider)}</StatusBadge>}
            </div>
            <blockquote className="mt-4 border-l-4 border-brand-200 pl-4 text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
              {feedback.originalText}
            </blockquote>
            {feedback.summary && (
              <div className="mt-4 rounded-lg bg-brand-50 px-4 py-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-700">
                  <Sparkles size={12} /> AI summary
                </p>
                <p className="mt-1 text-sm text-brand-900">{feedback.summary}</p>
              </div>
            )}
            {feedback.bugDescription && (
              <div className="mt-3 rounded-lg bg-rose-50 px-4 py-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-rose-700">Bug description</p>
                <p className="mt-1 text-sm text-rose-900">{feedback.bugDescription}</p>
              </div>
            )}
            {feedback.featureRequests.length > 0 && (
              <div className="mt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Feature requests detected</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {feedback.featureRequests.map((feature) => (
                    <StatusBadge key={feature} tone="violet">{feature}</StatusBadge>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card className="p-4">
            <SectionTitle title="Analysis history" description="Every provider run is stored, including failures" />
            {analyses.length === 0 ? (
              <EmptyState icon={BrainCircuit} title="No analysis runs yet" description="Use Re-analyse to run the configured provider." />
            ) : (
              <div className="mt-4 space-y-3">
                {analyses.map((run) => (
                  <div key={run.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone={run.success ? 'green' : 'red'}>{run.success ? 'Success' : 'Failed'}</StatusBadge>
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{titleCase(run.provider)}</span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">{run.mode} · {run.modelName || 'n/a'}</span>
                        {run.primary && <StatusBadge tone="blue">Primary</StatusBadge>}
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <Clock size={11} /> {(run.latencyMs ?? '-')} ms ? {formatDate(run.createdAt, true)}
                      </span>
                    </div>
                    {run.success ? (
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                        <span>Sentiment: <strong>{titleCase(run.sentiment)}</strong></span>
                        <span>Category: <strong>{titleCase(run.category)}</strong></span>
                        {run.topic && <span>Topic: {run.topic}</span>}
                        {run.urgency && <span>Urgency: {titleCase(run.urgency)}</span>}
                        {run.confidence != null && <span>Confidence: {formatPercent(run.confidence * 100)}</span>}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-rose-600">{run.errorMessage || 'The provider did not return a result.'}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-4">
            <SectionTitle title="Record metadata" />
            <dl className="mt-3 space-y-2 text-sm">
              {[
                ['Author', feedback.authorName || 'Anonymous'],
                ['Email', feedback.authorEmail || '—'],
                ['Rating', feedback.rating ? `${feedback.rating} / 5` : '—'],
                ['Source', titleCase(feedback.source)],
                ['Language', feedback.language || '—'],
                ['Submitted', formatDate(feedback.submittedAt, true)],
                ['Analysed at', feedback.analyzedAt ? formatDate(feedback.analyzedAt, true) : '—'],
                ['Confidence', feedback.analysisConfidence != null ? formatPercent(feedback.analysisConfidence * 100) : '—'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="max-w-[60%] break-words text-right text-xs font-semibold text-slate-800 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
            {feedback.issueGroupId && (
              <Link to={`/products/${feedback.productId}/issues`} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700">
                Part of issue: {feedback.issueTitle || `#${feedback.issueGroupId}`} <ExternalLink size={11} />
              </Link>
            )}
          </Card>

          <Card className="p-4">
            <SectionTitle title="Similar feedback" description="TF-IDF cosine similarity" />
            {!similarFeedback || similarFeedback.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">No similar records found above the similarity threshold.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {similarFeedback.map((item) => (
                  <Link key={item.id} to={`/feedback/${item.id}`} className="block rounded-lg border border-slate-100 px-3 py-2 transition hover:bg-slate-50 dark:hover:bg-slate-800/60 dark:bg-slate-950/40">
                    <p className="line-clamp-2 text-xs text-slate-700 dark:text-slate-300">{item.originalText}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{titleCase(item.sentiment || 'pending')} · {formatDate(item.submittedAt)}</p>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Override classification"
        description="Manual overrides are stored as the primary classification for this record."
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" form="classification-form" loading={saving}>Save override</Button>
          </>
        }
      >
        {form && (
          <form id="classification-form" onSubmit={save} className="space-y-4">
            {formError && <Alert tone="red">{formError}</Alert>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Sentiment">
                <Select value={form.sentiment} onChange={(e) => setForm({ ...form, sentiment: e.target.value })}>
                  {sentiments.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
                </Select>
              </Field>
              <Field label="Category">
                <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {categories.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
                </Select>
              </Field>
              <Field label="Severity">
                <Select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                  <option value="">Not set</option>
                  {severities.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
                </Select>
              </Field>
              <Field label="Urgency">
                <Select value={form.urgency} onChange={(e) => setForm({ ...form, urgency: e.target.value })}>
                  <option value="">Not set</option>
                  {urgencies.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Summary">
              <Textarea maxLength={500} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
            </Field>
          </form>
        )}
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete feedback"
        description="This permanently removes the record and its analysis history."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="danger" loading={deleting} onClick={remove}>Delete</Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-400">This action cannot be undone.</p>
      </Modal>
    </div>
  )
}