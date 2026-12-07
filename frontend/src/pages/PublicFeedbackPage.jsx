import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { BrainCircuit, CheckCircle2, MessageSquare, Send, ShieldCheck, Star } from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import { useAsync } from '../lib/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Alert } from '@/components/ui/alert'
import { Loader2, AlertTriangle } from 'lucide-react'

const badgeTone = { green:'border-emerald-500/20 bg-emerald-500/10 text-emerald-300', red:'border-rose-500/20 bg-rose-500/10 text-rose-300', amber:'border-amber-500/20 bg-amber-500/10 text-amber-300', blue:'border-sky-500/20 bg-sky-500/10 text-sky-300', violet:'border-violet-500/20 bg-violet-500/10 text-violet-300', slate:'border-white/10 bg-white/[0.05] text-[#B3B3B3]' }
function StatusBadge({ tone='slate', className='', children }) { return <Badge variant="outline" className={(badgeTone[tone]||badgeTone.slate) + ' ' + (className||'')}>{children}</Badge> }
function Field({ label, hint, children, required=false }) { return <label className="block space-y-1.5"><span className="block text-xs font-medium text-muted-foreground">{label}{required && <span className="ml-1 text-rose-400">*</span>}</span>{children}{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</label> }
function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><AlertTriangle size={22} className="text-rose-400" /><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }

const emptyForm = { text: '', authorName: '', authorEmail: '', rating: 5 }

export default function PublicFeedbackPage() {
  const { publicKey } = useParams()
  const [form, setForm] = useState(emptyForm)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')
  const [rating, setRating] = useState(5)

  const { data: product, loading, error: loadError } = useAsync(async () => {
    const response = await api.get(`/public/products/${publicKey}`)
    return response.data
  }, [publicKey])

  const submit = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      await api.post(`/public/products/${publicKey}/feedback`, {
        text: form.text,
        authorName: form.authorName || undefined,
        authorEmail: form.authorEmail || undefined,
        rating: Number(form.rating),
      })
      setSubmitted(true)
      setForm(emptyForm)
      setRating(5)
    } catch (err) {
      setError(errorMessage(err, 'Your feedback could not be submitted. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <Loading label="Loading feedback form…" full />
  if (loadError) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <ErrorState error={loadError} title="This feedback form is unavailable" />
        <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
          The form may be disabled, or the link may be incorrect. Contact the product team that shared it with you.
        </p>
      </div>
    )
  }

  if (!product.webFormEnabled) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Card className="px-6 py-12 text-center">
          <ShieldCheck size={28} className="mx-auto text-slate-400" />
          <h1 className="mt-3 text-lg font-semibold text-slate-900 dark:text-slate-100">This form is currently closed</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">The team is not accepting feedback through this link right now.</p>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950/40 px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-md bg-brand-600 text-white">
            <BrainCircuit size={22} />
          </span>
          <p className="mt-3 text-xs font-medium uppercase tracking-widest text-slate-500 dark:text-slate-400">FeedbackIQ</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">{product.name}</h1>
          {product.description && <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">{product.description}</p>}
        </div>

        <Card className="p-5 sm:p-6">
          {submitted ? (
            <div className="py-8 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 size={28} />
              </span>
              <h2 className="mt-3 text-lg font-semibold text-slate-900 dark:text-slate-100">Thank you for your feedback</h2>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
                Your response has been received and will be reviewed by the product team.
              </p>
              <Button variant="secondary" className="mt-5" onClick={() => setSubmitted(false)}>
                Submit another response
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="flex items-center gap-2">
                <StatusBadge tone="blue"><MessageSquare size={12} /> Anonymous feedback form</StatusBadge>
              </div>
              {error && <Alert tone="red">{error}</Alert>}
              <Field label="Your feedback" hint="Be as specific as you like. 3 to 5000 characters.">
                <Textarea
                  required
                  minLength={3}
                  maxLength={5000}
                  rows={5}
                  placeholder="What went well What could be better"
                  value={form.text}
                  onChange={(event) => setForm({ ...form, text: event.target.value })}
                />
              </Field>

              <Field label="How would you rate your experience">
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setRating(value)
                        setForm({ ...form, rating: value })
                      }}
                      className="rounded-lg p-1 transition hover:bg-amber-50"
                      aria-label={`${value} star${value === 1 ? '' : 's'}`}
                    >
                      <Star
                        size={26}
                        className={value <= Number(form.rating) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-xs font-medium text-slate-500 dark:text-slate-400">{form.rating} / 5</span>
                </div>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name" hint="Optional">
                  <Input
                    maxLength={150}
                    value={form.authorName}
                    onChange={(event) => setForm({ ...form, authorName: event.target.value })}
                    placeholder="Your name"
                  />
                </Field>
                <Field label="Email" hint="Optional, never shown publicly">
                  <Input
                    type="email"
                    maxLength={200}
                    value={form.authorEmail}
                    onChange={(event) => setForm({ ...form, authorEmail: event.target.value })}
                    placeholder="you@example.com"
                  />
                </Field>
              </div>

              <Button type="submit" className="w-full" loading={submitting} disabled={rating < 1}>
                <Send size={15} /> Submit feedback
              </Button>
              <p className="flex items-center justify-center gap-1 text-center text-[11px] text-slate-400">
                <ShieldCheck size={11} /> Your response is stored securely and used only to improve this product.
              </p>
            </form>
          )}
        </Card>
      </div>
    </div>
  )
}