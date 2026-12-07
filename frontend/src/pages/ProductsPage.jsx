import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertOctagon, Boxes, Lightbulb, MessageSquare, Plus, RefreshCw, Search, Sparkles, Trash2 } from 'lucide-react'
import { useProducts } from '../context/ProductContext'
import { useToast } from '../context/ToastContext'
import { api, errorMessage } from '../lib/api'
import { useAsync, useDebounced } from '../lib/hooks'
import { formatNumber, relativeTime, titleCase } from '../lib/format'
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
function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><AlertTriangle size={22} className="text-rose-400" /><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }
function EmptyState({ icon: Icon, title, description, action }) { return (<div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center"><div className="rounded-2xl bg-muted p-3 text-muted-foreground">{Icon ? <Icon size={22} /> : null}</div><div><p className="text-sm font-semibold text-foreground">{title}</p>{description && <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted-foreground">{description}</p>}</div>{action ? <div>{action}</div> : null}</div>) }
function Modal({ open, onClose, title, description, children, footer }) { return (<Dialog open={open} onOpenChange={(v)=>{ if(!v) onClose(); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader><div>{children}</div>{footer && <DialogFooter>{footer}</DialogFooter>}</DialogContent></Dialog>) }
function Pagination({ page, totalPages, onChange, totalElements }) { if (!totalPages) return null; return (<div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground"><span>Page {page + 1} of {totalPages}{totalElements !== undefined ? ' | ' + totalElements + ' records' : ''}</span><div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={page === 0} onClick={() => onChange(page - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => onChange(page + 1)}>Next</Button></div></div>) }

const emptyForm = {
  name: '',
  description: '',
  category: '',
  industry: '',
  status: 'ACTIVE',
  autoAnalyze: false,
  webFormEnabled: true,
}

export default function ProductsPage() {
  const { refresh } = useProducts()
  const toast = useToast()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const debouncedQuery = useDebounced(query)

  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [archiveTarget, setArchiveTarget] = useState(null)
  const [archiving, setArchiving] = useState(false)

  const { data, loading, error, reload } = useAsync(async () => {
    const response = await api.get('/products', {
      params: { q: debouncedQuery || undefined, status: status || undefined, page, size: 9 },
    })
    return response.data
  }, [debouncedQuery, status, page])

  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      const { data: created } = await api.post('/products', {
        ...form,
        category: form.category || undefined,
        industry: form.industry || undefined,
      })
      toast.success(`Product "${created.name}" created.`)
      setCreateOpen(false)
      setForm(emptyForm)
      await refresh()
      navigate(`/products/${created.id}`)
    } catch (err) {
      setFormError(errorMessage(err, 'Unable to create the product.'))
    } finally {
      setSaving(false)
    }
  }

  const archive = async () => {
    if (!archiveTarget) return
    setArchiving(true)
    try {
      await api.delete(`/products/${archiveTarget?.id}`)
      toast.success(`"${archiveTarget?.name || "Product"}" archived.`)
      setArchiveTarget(null)
      await refresh()
      reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Unable to archive the product.'))
    } finally {
      setArchiving(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Workspace"
        title="Products"
        description="Every feedback, issue and feature view is scoped to a product workspace."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus size={16} /> New product
          </Button>
        }
      />

      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            className="pl-9"
            placeholder="Search products by name"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(0)
            }}
          />
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value)
              setPage(0)
            }}
            className="w-40"
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="PAUSED">Paused</option>
            <option value="ARCHIVED">Archived</option>
          </Select>
          <Button variant="secondary" size="md" onClick={reload}>
            <RefreshCw size={15} /> Refresh
          </Button>
        </div>
      </Card>

      {loading && !data ? (
        <Loading label="Loading products…" />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.content.length ? (
        <Card>
          <EmptyState
            icon={Boxes}
            title="No products found"
            description={query || status ? 'Try clearing the filters.' : 'Create your first product to start collecting feedback.'}
            action={
              <Button onClick={() => setCreateOpen(true)}>
                <Plus size={16} /> New product
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data?.content.map((product) => (
              <Card key={product.id} className="flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{product.name}</h3>
                      {product.demoData && <StatusBadge tone="violet"><Sparkles size={11} /> Demo</StatusBadge>}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] font-medium uppercase tracking-wide text-slate-400">
                      {product.category || 'Uncategorised'} · {product.industry || 'No industry'}
                    </p>
                  </div>
                  <StatusBadge tone={product.status === 'ACTIVE' ? 'green' : product.status === 'PAUSED' ? 'amber' : 'slate'}>
                    {titleCase(product.status)}
                  </StatusBadge>
                </div>
                <p className="mt-1.5 line-clamp-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {product.description || 'No description provided.'}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-md bg-slate-50 dark:bg-slate-950/40 py-1.5">
                    <p className="flex items-center justify-center gap-1 text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <MessageSquare size={10} /> Feedback
                    </p>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{formatNumber(product.feedbackCount)}</p>
                  </div>
                  <div className="rounded-md bg-slate-50 dark:bg-slate-950/40 py-1.5">
                    <p className="flex items-center justify-center gap-1 text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <AlertOctagon size={10} /> Issues
                    </p>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{formatNumber(product.openIssueCount)}</p>
                  </div>
                  <div className="rounded-md bg-slate-50 dark:bg-slate-950/40 py-1.5">
                    <p className="flex items-center justify-center gap-1 text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <Lightbulb size={10} /> Features
                    </p>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{formatNumber(product.featureRequestCount)}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-400">Updated {relativeTime(product.updatedAt)}</p>
                  <div className="flex items-center gap-1.5">
                    {product.status !== 'ARCHIVED' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-rose-600 hover:bg-rose-50"
                        onClick={() => setArchiveTarget(product)}
                        title="Archive product"
                      >
                        <Trash2 size={14} />
                      </Button>
                    )}
                    <Link to={`/products/${product.id}`}>
                      <Button variant="secondary" size="sm">Open</Button>
                    </Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
          <Card>
            <Pagination page={data?.page} totalPages={data?.totalPages} totalElements={data?.totalElements} onChange={setPage} />
          </Card>
        </>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create a product"
        description="Feedback, analytics and issues will be scoped to this workspace."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" form="create-product-form" loading={saving}>Create product</Button>
          </>
        }
      >
        <form id="create-product-form" onSubmit={submit} className="space-y-4">
          {formError && <Alert tone="red">{formError}</Alert>}
          <Field label="Product name">
            <Input
              required
              maxLength={150}
              placeholder="Nimbus Notes"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </Field>
          <Field label="Description">
            <Textarea
              maxLength={2000}
              placeholder="What does this product do and who uses it"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category">
              <Input
                maxLength={100}
                placeholder="Productivity"
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
              />
            </Field>
            <Field label="Industry">
              <Input
                maxLength={100}
                placeholder="SaaS"
                value={form.industry}
                onChange={(event) => setForm({ ...form, industry: event.target.value })}
              />
            </Field>
          </div>
          <Field label="Status">
            <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
            </Select>
          </Field>
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
                checked={form.autoAnalyze}
                onChange={(event) => setForm({ ...form, autoAnalyze: event.target.checked })}
              />
              Automatically analyse new feedback in the background
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
                checked={form.webFormEnabled}
                onChange={(event) => setForm({ ...form, webFormEnabled: event.target.checked })}
              />
              Enable the public web feedback form
            </label>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="Archive product"
        description="The product is hidden from active views. Existing feedback is retained."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setArchiveTarget(null)}>Cancel</Button>
            <Button variant="danger" loading={archiving} onClick={archive}>Archive product</Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-400">
          You are about to archive <strong>{archiveTarget?.name || 'this product'}</strong>. You can still view it by filtering for archived
          products.
        </p>
      </Modal>
    </div>
  )
}