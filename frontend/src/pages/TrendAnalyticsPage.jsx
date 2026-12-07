import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { IconAlertTriangle, IconArrowDownRight, IconArrowUpRight, IconCalendar, IconRefresh, IconTrendingUp } from '@tabler/icons-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from 'recharts'
import { api } from '../lib/api'
import { formatNumber, formatPercent, titleCase } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { Button } from '@/components/ui/button'
import { Loader2 } from 'lucide-react'

function Select({ className='', children, ...props }) { return <select className={'h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ' + (className||'')} {...props}>{children}</select> }
function PageHeader({ eyebrow, title, description, actions }) { return (<div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0">{eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>{description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</div>) }
function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }
function CompactEmpty({ icon: Icon, children }) { return <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 px-4 py-6 text-center">{Icon && <Icon size={18} className="text-muted-foreground/60" />}<p className="max-w-xs text-xs leading-5 text-muted-foreground">{children}</p></div> }
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'

const rangeOptions = [
  { value: 30, label: 'Last 30 days' },
  { value: 60, label: 'Last 60 days' },
  { value: 90, label: 'Last 90 days' },
  { value: 180, label: 'Last 180 days' },
]

function buildRange(days) {
  const to = new Date()
  const from = new Date()
  from.setDate(from.getDate() - days)
  from.setHours(0, 0, 0, 0)
  return { from: from.toISOString(), to: to.toISOString() }
}

const toneBadge = (tone) => {
  if (tone === 'red') return 'border-rose-400/20 bg-rose-400/10 text-rose-300'
  if (tone === 'green') return 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'
  if (tone === 'amber') return 'border-amber-400/20 bg-amber-400/10 text-amber-300'
  return 'border-white/10 bg-white/[0.04] text-[#D4D4D4]'
}

export default function TrendAnalyticsPage() {
  const { productId } = useParams()
  const [days, setDays] = useState(30)
  const [granularity, setGranularity] = useState('day')
  const range = useMemo(() => buildRange(days), [days])

  const { data, loading, error, reload } = useAsync(async () => {
    const [trends, compare, anomalies] = await Promise.all([
      api.get(`/products/${productId}/analytics/trends`, { params: { granularity, ...range } }),
      api.get(`/products/${productId}/analytics/compare`, { params: range }),
      api.get(`/products/${productId}/analytics/anomalies`, { params: range }),
    ])
    return { trends: trends.data, compare: compare.data, anomalies: anomalies.data }
  }, [productId, granularity, range])

  if (loading && !data) return <Loading label="Computing trends..." full />
  if (error) return <ErrorState error={error} onRetry={reload} />

  const { trends, compare, anomalies } = data
  const points = trends.points || []
  const totals = trends.totals || { total: 0, positive: 0, negative: 0, neutral: 0 }
  const comparison = [
    { label: 'Negative feedback', value: compare.negativeChangePercent, current: compare.current.negative || 0, invert: true },
    { label: 'Positive feedback', value: compare.positiveChangePercent, current: compare.current.positive || 0, invert: false },
    { label: 'Feedback volume', value: compare.volumeChangePercent, current: compare.current.total || 0, invert: false },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Trend analytics"
        title="Sentiment over time"
        description="Daily or weekly trends plus statistically grounded negative-feedback anomaly detection."
        actions={
          <>
            <Select value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-36">
              {rangeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </Select>
            <Select value={granularity} onChange={(e) => setGranularity(e.target.value)} className="w-28">
              <option value="day">Daily</option>
              <option value="week">Weekly</option>
            </Select>
            <Button variant="secondary" size="sm" onClick={reload}><IconRefresh size={14} /></Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Feedback in range', value: formatNumber(totals.total), hint: `${formatNumber(points.length)} ${granularity === 'day' ? 'days' : 'weeks'} of data`, icon: IconCalendar, tone: 'slate' },
          { label: 'Positive', value: formatNumber(totals.positive), hint: formatPercent(totals.positivePercent || 0), icon: IconTrendingUp, tone: 'green' },
          { label: 'Negative', value: formatNumber(totals.negative), hint: formatPercent(totals.negativePercent || 0), icon: IconAlertTriangle, tone: 'red' },
          { label: 'Neutral', value: formatNumber(totals.neutral), hint: formatPercent(totals.neutralPercent || 0), icon: IconCalendar, tone: 'slate' },
        ].map((item) => {
          const Icon = item.icon
          return (
            <Card key={item.label} className="border-white/[0.08] bg-[#0D0D0D] shadow-none">
              <CardHeader className="flex flex-row items-start justify-between space-y-0 p-4 pb-1.5">
                <div>
                  <CardDescription className="text-[11px] uppercase tracking-[0.14em] text-[#8A8A8A]">{item.label}</CardDescription>
                  <CardTitle className="mt-1.5 text-2xl font-semibold tracking-tight text-white">{item.value}</CardTitle>
                </div>
                <span className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-2 text-[#D4D4D4]"><Icon size={16} /></span>
              </CardHeader>
              <CardContent className="p-4 pt-0"><p className="text-[11px] text-[#8A8A8A]">{item.hint}</p></CardContent>
            </Card>
          )
        })}
      </div>

      <Card className="border-white/[0.08] bg-[#0D0D0D] shadow-none">
        <CardHeader className="border-b border-white/[0.08] px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-semibold text-white">Sentiment trend</CardTitle>
              <CardDescription className="mt-1 text-xs text-[#A3A3A3]">{trends.from} - {trends.to} ? grouped by {trends.granularity}</CardDescription>
            </div>
            <div className="flex gap-2">
              <Badge className={toneBadge('green')}>Positive</Badge>
              <Badge className={toneBadge('red')}>Negative</Badge>
              <Badge variant="outline" className="border-white/10 bg-white/[0.03] text-[#B3B3B3]">Neutral</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4">
          {points.length === 0 ? (
            <CompactEmpty icon={IconTrendingUp}>There is no feedback in the selected range.</CompactEmpty>
          ) : (
            <ChartContainer config={{ positive: { label: 'Positive', color: '#34D399' }, negative: { label: 'Negative', color: '#FB7185' }, neutral: { label: 'Neutral', color: '#A3A3A3' } }} className="h-[220px] w-full">
              <AreaChart data={points} margin={{ left: 8, right: 8, top: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#8A8A8A', fontSize: 11 }} minTickGap={24} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#8A8A8A', fontSize: 11 }} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Area type="monotone" dataKey="positive" name="Positive" stroke="var(--color-positive)" fill="var(--color-positive)" fillOpacity={0.12} strokeWidth={2} />
                <Area type="monotone" dataKey="negative" name="Negative" stroke="var(--color-negative)" fill="var(--color-negative)" fillOpacity={0.12} strokeWidth={2} />
                <Area type="monotone" dataKey="neutral" name="Neutral" stroke="var(--color-neutral)" fill="var(--color-neutral)" fillOpacity={0.08} strokeWidth={2} />
              </AreaChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-white/[0.08] bg-[#0D0D0D] shadow-none xl:col-span-8">
          <CardHeader className="border-b border-white/[0.08] px-4 py-3">
            <CardTitle className="text-sm font-semibold text-white">Feedback volume</CardTitle>
            <CardDescription className="mt-1 text-xs text-[#A3A3A3]">Total records per bucket</CardDescription>
          </CardHeader>
          <CardContent className="p-4">
            {points.length === 0 ? (
              <CompactEmpty icon={IconCalendar}>No volume data in this range.</CompactEmpty>
            ) : (
              <ChartContainer config={{ total: { label: 'Feedback', color: '#E5E5E5' } }} className="h-[260px] w-full">
                <BarChart data={points} margin={{ left: 8, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#8A8A8A', fontSize: 11 }} minTickGap={24} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#8A8A8A', fontSize: 11 }} />
                  <ChartTooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<ChartTooltipContent />} />
                  <Bar dataKey="total" name="Feedback" radius={[6, 6, 0, 0]} barSize={22}>
                    {points.map((point) => (<Cell key={point.date} fill={point.negative > point.positive ? '#FB7185' : '#E5E5E5'} />))}
                  </Bar>
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-white/[0.08] bg-[#0D0D0D] shadow-none xl:col-span-4">
          <CardHeader className="border-b border-white/[0.08] px-4 py-3">
            <CardTitle className="text-sm font-semibold text-white">Period comparison</CardTitle>
            <CardDescription className="mt-1 text-xs text-[#A3A3A3]">{compare.currentLabel} vs {compare.previousLabel}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-white/[0.06]">
              {comparison.map((metric) => {
                const up = metric.value >= 0
                const good = metric.invert ? !up : up
                return (
                  <div key={metric.label} className="flex items-center justify-between gap-3 px-5 py-4">
                    <div>
                      <p className="text-sm font-medium text-[#EAEAEA]">{metric.label}</p>
                      <p className="text-[11px] text-[#8A8A8A]">{formatNumber(metric.current)} now</p>
                    </div>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${good ? 'bg-emerald-400/10 text-emerald-300' : 'bg-rose-400/10 text-rose-300'}`}>
                      {up ? <IconArrowUpRight size={13} /> : <IconArrowDownRight size={13} />}
                      {metric.value > 0 ? '+' : ''}{metric.value.toFixed(1)}%
                    </span>
                  </div>
                )
              })}
            </div>
            <div className="border-t border-white/[0.08] bg-white/[0.02] px-5 py-4 text-[11px] leading-relaxed text-[#A3A3A3]">
              Current: {formatNumber(compare.current.total)} records ({formatNumber(compare.current.negative)} negative). Previous: {formatNumber(compare.previous.total)} records ({formatNumber(compare.previous.negative)} negative).
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-white/[0.08] bg-[#0D0D0D] shadow-none">
        <CardHeader className="border-b border-white/[0.08] px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 rounded-xl border border-white/[0.08] bg-white/[0.04] p-2 text-[#D4D4D4]"><IconAlertTriangle size={16} /></span>
              <div>
                <CardTitle className="text-sm font-semibold text-white">Detected anomalies</CardTitle>
                <CardDescription className="mt-1 text-xs text-[#A3A3A3]">Negative spikes flagged against the prior 7-day mean and standard deviation</CardDescription>
              </div>
            </div>
            <Badge className={toneBadge(anomalies.length ? 'amber' : 'green')}>{anomalies.length} detected</Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {anomalies.length === 0 ? (
            <div className="p-5"><CompactEmpty icon={IconAlertTriangle}>No negative-feedback spike passed the detection thresholds.</CompactEmpty></div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {anomalies.map((anomaly) => (
                <div key={anomaly.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Badge className={toneBadge(anomaly.severity === 'CRITICAL' ? 'red' : 'amber')}>{titleCase(anomaly.severity)}</Badge>
                      <p className="truncate text-sm font-medium text-white">{anomaly.title}</p>
                    </div>
                    <span className="text-[11px] text-[#8A8A8A]">{anomaly.periodStart} - {anomaly.periodEnd}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#A3A3A3]">{anomaly.description}</p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#8A8A8A]">
                    <span>Observed: <strong className="font-semibold text-[#E5E5E5]">{formatNumber(anomaly.currentValue)}</strong></span>
                    <span>Baseline: <strong className="font-semibold text-[#E5E5E5]">{formatNumber(anomaly.baselineValue)}</strong></span>
                    <span>Change: <strong className="font-semibold text-[#E5E5E5]">{formatPercent(anomaly.percentChange)}</strong></span>
                    <span>Score: <strong className="font-semibold text-[#E5E5E5]">{anomaly.score.toFixed(2)}</strong></span>
                  </div>
                  {anomaly.evidence.length > 0 && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {anomaly.evidence.slice(0, 2).map((evidence) => (
                        <p key={evidence.feedbackId} className="line-clamp-1 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[11px] text-[#B3B3B3]">#{evidence.feedbackId} - {evidence.text}</p>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
