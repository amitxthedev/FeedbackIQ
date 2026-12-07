import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertOctagon, ArrowUpRight, Copy, ExternalLink, KeyRound, Lightbulb, MessageSquare, Pencil, RefreshCw, Sparkles, Users } from 'lucide-react'
import { useProducts } from '../context/ProductContext'
import { useToast } from '../context/ToastContext'
import { api, errorMessage } from '../lib/api'
import { formatNumber, formatPercent, relativeTime, titleCase, truncate } from '../lib/format'
import { useAsync } from '../lib/hooks'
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
function PageHeader({ eyebrow, title, description, actions, meta }) { return (<div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0">{eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>{description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}{meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</div>) }
function SectionTitle({ title, description, actions }) { return (<div className="flex items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-foreground">{title}</h2>{description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}</div>{actions}</div>) }
function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><AlertTriangle size={22} className="text-rose-400" /><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }
function EmptyState({ icon: Icon, title, description, action }) { return (<div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center"><div className="rounded-2xl bg-muted p-3 text-muted-foreground">{Icon ? <Icon size={22} /> : null}</div><div><p className="text-sm font-semibold text-foreground">{title}</p>{description && <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted-foreground">{description}</p>}</div>{action ? <div>{action}</div> : null}</div>) }
function Modal({ open, onClose, title, description, children, footer }) { return (<Dialog open={open} onOpenChange={(v)=>{ if(!v) onClose(); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader><div>{children}</div>{footer && <DialogFooter>{footer}</DialogFooter>}</DialogContent></Dialog>) }
function MetricStrip({ items = [], columns = 4, className = '' }) { const grids = {2:'grid-cols-1 sm:grid-cols-2',3:'grid-cols-1 sm:grid-cols-3',4:'grid-cols-2 xl:grid-cols-4'}; return (<Card className={className}><div className={'grid gap-px bg-border ' + (grids[columns]||grids[4])}>{items.map((item)=>{ const Icon=item.icon; return <div key={item.label} className="min-w-0 bg-card px-4 py-3"><div className="flex items-center justify-between gap-2"><p className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{item.label}</p>{Icon && <span className="rounded-md bg-muted p-1.5 text-muted-foreground"><Icon size={13} /></span>}</div><p className="mt-1.5 text-[22px] font-semibold leading-none tracking-tight text-foreground">{item.value}</p>{item.hint && <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.hint}</p>}</div> })}</div></Card>) }


export default function ProductDetailsPage() {
  const { productId } = useParams()
  const { selectProduct, refresh: refreshProducts } = useProducts()
  const navigate = useNavigate()
  const toast = useToast()
  const [editOpen, setEditOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const { data, loading, error, reload } = useAsync(async () => {
    const [product, overview, issues, feedback] = await Promise.all([
      api.get(`/products/${productId}`),
      api.get(`/products/${productId}/analytics/overview`),
      api.get(`/products/${productId}/issues`),
      api.get(`/products/${productId}/feedback`, { params: { size: 5, sort: 'newest' } }),
    ])
    return { product: product.data, overview: overview.data, issues: issues.data, feedback: feedback.data?.content }
  }, [productId])

  const [form, setForm] = useState(null)

  const openEdit = () => {
    if (!data?.product) return
    setForm({
      name: data?.product.name || '',
      description: data?.product.description || '',
      category: data?.product.category || '',
      industry: data?.product.industry || '',
      status: data?.product.status || 'ACTIVE',
      autoAnalyze: data?.product.autoAnalyze,
      webFormEnabled: data?.product.webFormEnabled,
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
      const { data: updated } = await api.put(`/products/${productId}`, form)
      toast.success(`Product "${updated.name}" updated.`)
      setEditOpen(false)
      await refreshProducts()
      reload()
    } catch (err) {
      setFormError(errorMessage(err, 'Unable to update the product.'))
    } finally {
      setSaving(false)
    }
  }

  const regenerateKey = async () => {
    try {
      const { data: updated } = await api.post(`/products/${productId}/public-key`)
      toast.success('Public form key regenerated. Update any embedded forms.')
      if (updated.publicKey) {
        selectProduct(updated.id)
      }
      reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Unable to regenerate the key.'))
    }
  }

  const copy = async (value, label) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`${label} copied to clipboard.`)
    } catch {
      toast.error('Clipboard access was blocked by the browser.')
    }
  }

  if (loading) return <Loading label="Loading product workspace…" full />
  if (error) return <ErrorState error={error} onRetry={reload} />

  const { product, overview, issues, feedback } = data
  if (!product) return null

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Product workspace"
        title={product.name}
        description={product.description || 'No description provided for this product.'}
        actions={
          <>
            {product.demoData && <StatusBadge tone="violet"><Sparkles size={12} /> Synthetic demo</StatusBadge>}
            <StatusBadge tone={product.status === 'ACTIVE' ? 'green' : product.status === 'PAUSED' ? 'amber' : 'slate'}>
              {titleCase(product.status)}
            </StatusBadge>
            <Button variant="secondary" size="sm" onClick={openEdit}>
              <Pencil size={14} /> Edit
            </Button>
            <Button size="sm" onClick={() => navigate(`/products/${productId}/feedback`)}>
              <MessageSquare size={14} /> Open feedback
            </Button>
          </>
        }
      />

      {product.demoData && (
        <Alert tone="violet" title="Synthetic demo workspace">
          Every feedback record, issue and metric in this workspace comes from labelled synthetic sample data generated
          by the seeder. It is not real customer data and must not be presented as such.
        </Alert>
      )}

      <MetricStrip
        items={[
          { label: 'Feedback records', value: formatNumber(product.feedbackCount), hint: `${formatNumber(overview.analyzedFeedback)} analysed`, icon: MessageSquare, tone: 'brand' },
          { label: 'Open issues', value: formatNumber(overview.openIssues), hint: `${formatNumber(overview.highPriorityIssues)} high priority`, icon: AlertOctagon, tone: 'amber' },
          { label: 'Feature requests', value: formatNumber(overview.distinctFeatureRequests), hint: `${formatNumber(overview.featureRequestMentions)} mentions`, icon: Lightbulb, tone: 'violet' },
          { label: 'Negative sentiment', value: formatPercent(overview.sentiment.negativePercent), hint: `${formatNumber(overview.sentiment.negative)} records`, icon: Users, tone: 'red' },
        ]}
        columns={4}
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-4 xl:col-span-2">
          <SectionTitle title="Workspace profile" description="Stored configuration for this product" />
          <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {[
              ['Category', product.category || '—'],
              ['Industry', product.industry || '—'],
              ['Auto-analysis', product.autoAnalyze ? 'Enabled' : 'Disabled'],
              ['Web form', product.webFormEnabled ? 'Enabled' : 'Disabled'],
              ['Created', relativeTime(product.createdAt)],
              ['Last updated', relativeTime(product.updatedAt)],
              ['Average rating', overview.averageRating ? overview.averageRating.toFixed(2) : '—'],
              ['Data sources used', formatNumber(overview.sourceCount)],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-1.5">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
                <dd className="text-sm font-semibold text-slate-800 dark:text-slate-200">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card className="p-4">
          <SectionTitle title="Public feedback form" description="Share this link to collect feedback" />
          <div className="mt-3 space-y-3">
            <div>
              <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <ExternalLink size={12} /> Form URL
              </p>
              <p className="break-all rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 px-2.5 py-2 text-xs text-slate-600 dark:text-slate-400">
                {product.webFormUrl}
              </p>
              <div className="mt-2 flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => copy(product.webFormUrl, 'Form URL')}>
                  <Copy size={13} /> Copy
                </Button>
                <a href={product.webFormUrl} target="_blank" rel="noreferrer">
                  <Button variant="secondary" size="sm">
                    <ExternalLink size={13} /> Open
                  </Button>
                </a>
              </div>
            </div>
            <div>
              <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <KeyRound size={12} /> Public key
              </p>
              <p className="break-all rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 px-2.5 py-2 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                {product.publicKey}
              </p>
              <Button variant="secondary" size="sm" className="mt-2" onClick={regenerateKey}>
                <RefreshCw size={13} /> Regenerate key
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3">
            <SectionTitle title="Recent feedback" description="Latest records in this workspace" />
            <Link to={`/products/${productId}/feedback`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:text-brand-800">
              View all <ArrowUpRight size={12} />
            </Link>
          </div>
          {feedback.length === 0 ? (
            <EmptyState icon={MessageSquare} title="No feedback yet" description="Import a file or add feedback manually to get started." />
          ) : (
            <div className="max-h-[260px] divide-y divide-slate-100 overflow-y-auto">
              {feedback.map((item) => (
                <Link key={item.id} to={`/feedback/${item.id}`} className="block px-4 py-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 dark:bg-slate-950/40">
                  <p className="truncate text-sm text-slate-700 dark:text-slate-300">{truncate(item.originalText, 180)}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {item.authorName || 'Anonymous'} · {titleCase(item.sentiment || 'PENDING')} · {relativeTime(item.submittedAt)}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3">
            <SectionTitle title="Top issues" description="Highest weighted priority" />
            <Link to={`/products/${productId}/issues`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:text-brand-800">
              View all <ArrowUpRight size={12} />
            </Link>
          </div>
          {issues.length === 0 ? (
            <EmptyState icon={AlertOctagon} title="No issue groups yet" description="Rebuild issues after analysing feedback." />
          ) : (
            <div className="max-h-[260px] divide-y divide-slate-100 overflow-y-auto">
              {issues.slice(0, 5).map((issue) => (
                <Link key={issue.id} to={`/products/${productId}/issues`} className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 dark:bg-slate-950/40">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{issue.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{issue.feedbackCount} mentions · {formatPercent(issue.negativePercent, 0)} negative</p>
                  </div>
                  <StatusBadge tone={issue.priority === 'CRITICAL' ? 'red' : issue.priority === 'HIGH' ? 'amber' : 'blue'}>
                    {issue.priorityScore.toFixed(1)}
                  </StatusBadge>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit product"
        description="Changes apply immediately to the workspace configuration."
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" form="edit-product-form" loading={saving}>Save changes</Button>
          </>
        }
      >
        {form && (
          <form id="edit-product-form" onSubmit={save} className="space-y-4">
            {formError && <Alert tone="red">{formError}</Alert>}
            <Field label="Product name">
              <Input required maxLength={150} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Description">
              <Textarea maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category">
                <Input maxLength={100} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </Field>
              <Field label="Industry">
                <Input maxLength={100} value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
              </Field>
            </div>
            <Field label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="ACTIVE">Active</option>
                <option value="PAUSED">Paused</option>
                <option value="ARCHIVED">Archived</option>
              </Select>
            </Field>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-600" checked={form.autoAnalyze} onChange={(e) => setForm({ ...form, autoAnalyze: e.target.checked })} />
                Automatically analyse new feedback
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-600" checked={form.webFormEnabled} onChange={(e) => setForm({ ...form, webFormEnabled: e.target.checked })} />
                Enable the public web form
              </label>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}