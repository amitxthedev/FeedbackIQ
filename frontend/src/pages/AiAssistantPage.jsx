import { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ArrowUp, Bot, CornerDownLeft, ExternalLink, ShieldCheck, User } from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import { formatDate, titleCase } from '../lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'

function GeminiMark({ className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 2.5L13.9 8.1L19.5 10L13.9 11.9L12 17.5L10.1 11.9L4.5 10L10.1 8.1L12 2.5Z" fill="url(#g1)" />
      <path d="M18.2 14.2L19.05 16.75L21.6 17.6L19.05 18.45L18.2 21L17.35 18.45L14.8 17.6L17.35 16.75L18.2 14.2Z" fill="url(#g2)" />
      <defs>
        <linearGradient id="g1" x1="4.5" y1="2.5" x2="19.5" y2="17.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7DD3FC" />
          <stop offset="0.5" stopColor="#A78BFA" />
          <stop offset="1" stopColor="#F472B6" />
        </linearGradient>
        <linearGradient id="g2" x1="14.8" y1="14.2" x2="21.6" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7DD3FC" />
          <stop offset="1" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
    </svg>
  )
}

const badgeTone = { green:'border-emerald-500/20 bg-emerald-500/10 text-emerald-300', red:'border-rose-500/20 bg-rose-500/10 text-rose-300', amber:'border-amber-500/20 bg-amber-500/10 text-amber-300', blue:'border-sky-500/20 bg-sky-500/10 text-sky-300', violet:'border-violet-500/20 bg-violet-500/10 text-violet-300', slate:'border-white/10 bg-white/[0.05] text-[#B3B3B3]' }
function StatusBadge({ tone='slate', className='', children }) { return <Badge variant="outline" className={(badgeTone[tone]||badgeTone.slate) + ' ' + (className||'')}>{children}</Badge> }
function PageHeader({ eyebrow, title, description, actions, meta }) { return (<div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0">{eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>{description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}{meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</div>) }

const starterQuestions = [
  'How is sentiment trending this week?',
  'Which recurring issues should we fix first?',
  'What are customers requesting most for the roadmap?',
  'Were any negative anomalies detected recently?',
  'How much feedback arrived in the selected period?',
  'Which sources are delivering the most feedback?',
]

function FactGrid({ facts }) {
  if (!facts?.length) return null
  return (
    <div className="rounded-lg border border-white/[0.08] bg-black/20">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-2">
        <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Grounded facts</p>
        <span className="text-[10px] text-[#777]">{facts.length} facts</span>
      </div>
      <div className="grid gap-px bg-white/[0.06] sm:grid-cols-2">
        {facts.map((fact) => (
          <div key={fact.label} className="flex items-center justify-between gap-3 bg-[#0D0D0D] px-3 py-2.5">
            <span className="text-[11px] text-muted-foreground">{fact.label}</span>
            <span className="text-[11px] font-medium text-foreground tabular-nums">{fact.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function EvidenceList({ evidence }) {
  if (!evidence?.length) return null
  return (
    <div className="rounded-lg border border-white/[0.08] bg-black/20">
      <div className="border-b border-white/[0.06] px-3 py-2">
        <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Evidence</p>
      </div>
      <div className="divide-y divide-white/[0.06]">
        {evidence.map((item) => (
          <a key={item.feedbackId} href={`/feedback/${item.feedbackId}`} className="flex items-start gap-2 px-3 py-2.5 text-[11px] text-muted-foreground transition-colors hover:bg-white/[0.03] hover:text-foreground">
            <ExternalLink size={11} className="mt-0.5 shrink-0 text-[#8A8A8A]" />
            <span className="line-clamp-2"><span className="font-medium text-foreground/85">#{item.feedbackId}</span> <span className="text-[#666]">/</span> {item.text}</span>
          </a>
        ))}
      </div>
    </div>
  )
}

export default function AiAssistantPage() {
  const { productId } = useParams()
  const [messages, setMessages] = useState([])
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const endRef = useRef(null)

  const ask = async (text) => {
    const trimmed = (text || question).trim()
    if (!trimmed || loading) return
    setQuestion('')
    setMessages((current) => [...current, { role: 'user', text: trimmed, at: new Date().toISOString() }])
    setLoading(true)
    try {
      const { data } = await api.post(`/products/${productId}/assistant`, { question: trimmed })
      setMessages((current) => [...current, { role: 'assistant', response: data, at: new Date().toISOString() }])
    } catch (err) {
      setMessages((current) => [...current, { role: 'error', text: errorMessage(err, 'The assistant could not answer that question.'), at: new Date().toISOString() }])
    } finally {
      setLoading(false)
      window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 50)
    }
  }

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      ask()
    }
  }

  const last = messages.length ? messages[messages.length - 1] : null
  const lastProvider = [...messages].reverse().find((m) => m.role === 'assistant')?.response?.provider

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="AI assistant"
        title="Ask your feedback data"
        description="Ask questions about this product. Answers are built from stored analytics, with the facts and evidence shown alongside the response."
        meta={(
          <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.10] bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-[#D4D4D4]">
            <GeminiMark className="h-4 w-4" />
            Powered by Gemini
          </span>
        )}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
        <Card className="flex min-h-[600px] flex-col overflow-hidden border-white/[0.08] bg-[#0B0B0B]">
          <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03]">
                <GeminiMark className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">Product assistant</p>
                <p className="text-[11px] text-muted-foreground">Grounded answers with evidence</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {lastProvider ? <StatusBadge tone="slate">{titleCase(lastProvider)}</StatusBadge> : null}
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/[0.08] px-2.5 py-1 text-[10px] font-medium text-emerald-300">
                <ShieldCheck size={11} />
                Grounded
              </span>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-5" style={{maxHeight: 'calc(100vh - 340px)'}}>
            {messages.length === 0 && (
              <div className="mx-auto flex max-w-2xl flex-col items-center justify-center py-10 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03]">
                  <GeminiMark className="h-7 w-7" />
                </div>
                <h3 className="mt-5 text-lg font-semibold tracking-tight text-foreground">What do you want to know?</h3>
                <p className="mt-2 max-w-md text-[13px] leading-6 text-muted-foreground">
                  Ask about sentiment, issues, feature requests, trends, anomalies, or sources. The answer will include the facts and feedback evidence behind it.
                </p>
                <div className="mt-6 grid w-full max-w-xl gap-2 sm:grid-cols-2">
                  {starterQuestions.slice(0, 4).map((item) => (
                    <button key={item} type="button" onClick={() => ask(item)} disabled={loading}
                      className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-3 text-left text-[12px] leading-5 text-[#D4D4D4] transition-colors hover:border-white/20 hover:bg-white/[0.05] hover:text-white disabled:opacity-50">
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message, index) => {
              if (message.role === 'user') {
                return (
                  <div key={index} className="flex justify-end gap-3">
                    <div className="max-w-[78%] rounded-2xl rounded-tr-md bg-white px-4 py-3 text-[13px] leading-6 text-black shadow-sm">
                      {message.text}
                    </div>
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.04] text-muted-foreground">
                      <User size={13} />
                    </span>
                  </div>
                )
              }
              if (message.role === 'error') {
                return (
                  <div key={index} className="flex gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-rose-500/20 bg-rose-500/10 text-rose-300">
                      <Bot size={13} />
                    </span>
                    <div className="max-w-[82%] rounded-2xl rounded-tl-md border border-rose-500/20 bg-rose-500/[0.06] px-4 py-3 text-[13px] leading-6 text-rose-200">
                      {message.text}
                    </div>
                  </div>
                )
              }

              const response = message.response
              return (
                <div key={index} className="flex gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.04]">
                    <GeminiMark className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 max-w-[86%] space-y-3">
                    <div className="rounded-2xl rounded-tl-md border border-white/[0.08] bg-white/[0.03] px-4 py-3.5 text-[13px] leading-7 text-[#DADADA]">
                      {response.answer}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.10] bg-white/[0.03] px-2 py-0.5 text-[#CFCFCF]">
                        <GeminiMark className="h-3 w-3" /> Gemini
                      </span>
                      {response.generatedBy && <StatusBadge tone="violet">{titleCase(response.generatedBy)}</StatusBadge>}
                      {response.provider && <StatusBadge tone="slate">{titleCase(response.provider)}</StatusBadge>}
                      {typeof response.latencyMs === 'number' && <span className="text-muted-foreground">{response.latencyMs} ms</span>}
                      {response.warning && <span className="text-amber-300">Warning: {response.warning}</span>}
                    </div>

                    <FactGrid facts={response.groundedFacts || []} />
                    <EvidenceList evidence={response.evidence || []} />

                    {(response.suggestedQuestions || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {response.suggestedQuestions.slice(0, 3).map((suggestion) => (
                          <button key={suggestion} type="button" onClick={() => ask(suggestion)}
                            className="rounded-full border border-white/[0.10] bg-white/[0.02] px-3 py-1.5 text-[11px] text-[#D4D4D4] transition-colors hover:border-white/20 hover:bg-white/[0.06] hover:text-white">
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    )}

                    {(response.dataWindowFrom || response.dataWindowTo) && (
                      <p className="text-[10px] text-muted-foreground">Window: {response.dataWindowFrom || '?'} to {response.dataWindowTo || '?'}</p>
                    )}
                  </div>
                </div>
              )
            })}

            {loading && (
              <div className="flex gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.04]">
                  <GeminiMark className="h-4 w-4" />
                </span>
                <div className="rounded-2xl rounded-tl-md border border-white/[0.08] bg-white/[0.03] px-4 py-3">
                  <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8A8A8A] [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8A8A8A] [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8A8A8A]" />
                    </span>
                    <span>Analysing product data</span>
                  </div>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="border-t border-white/[0.06] bg-[#0A0A0A] p-3 sm:p-4">
            <div className="rounded-xl border border-white/[0.10] bg-white/[0.02] p-2">
              <Textarea
                className="min-h-[52px] resize-none border-0 bg-transparent px-2 py-2 text-sm text-foreground shadow-none placeholder:text-[#666] focus-visible:ring-0"
                rows={2}
                placeholder="Ask about sentiment, issues, features, anomalies..."
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={onKeyDown}
                maxLength={1000}
              />
              <div className="flex items-center justify-between gap-3 px-1 pb-1 pt-2">
                <p className="flex items-center gap-1 text-[10px] text-muted-foreground"><CornerDownLeft size={10} /> Enter to send <span className="text-[#555]">?</span> Shift+Enter for new line</p>
                <Button onClick={() => ask()} disabled={!question.trim() || loading} className="h-9 rounded-lg bg-white px-4 text-black hover:bg-[#E6E6E6]">
                  <ArrowUp size={15} />
                  <span>Send</span>
                </Button>
              </div>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="border-white/[0.08] bg-[#0B0B0B] p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-foreground">Suggested questions</p>
                <p className="mt-1 text-[11px] leading-5 text-muted-foreground">Good starting points for this product.</p>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {starterQuestions.map((item) => (
                <button key={item} type="button" onClick={() => ask(item)} disabled={loading}
                  className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2.5 text-left text-[12px] leading-5 text-[#D4D4D4] transition-colors hover:border-white/20 hover:bg-white/[0.05] hover:text-white disabled:opacity-50">
                  {item}
                </button>
              ))}
            </div>
          </Card>

          <Card className="border-white/[0.08] bg-[#0B0B0B] p-4">
            <p className="text-sm font-medium text-foreground">Response details</p>
            <div className="mt-3 space-y-3 text-[11px] leading-5 text-muted-foreground">
              <div className="flex gap-2.5"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.03]"><GeminiMark className="h-3.5 w-3.5" /></span><p><span className="text-foreground/85">Powered by Gemini.</span> The interface is branded for Gemini; responses are shown with the provider metadata returned by the API.</p></div>
              <div className="flex gap-2.5"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.03]"><ShieldCheck size={13} className="text-emerald-400" /></span><p>Answers are based on stored product analytics and matching feedback evidence.</p></div>
              <div className="flex gap-2.5"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.03]"><ExternalLink size={13} className="text-[#A3A3A3]" /></span><p>Evidence links open the source feedback record.</p></div>
            </div>
            <div className="mt-4 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[11px] text-muted-foreground">
              <span className="text-foreground/80">Last response:</span> {last ? formatDate(last.at, true) : 'None yet'}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
