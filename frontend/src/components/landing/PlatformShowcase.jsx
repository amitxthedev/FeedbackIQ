import { motion } from 'motion/react'
import { IconRobot, IconFileSpreadsheet, IconFileText, IconMessage, IconSearch, IconTrendingUp } from '@tabler/icons-react'
import { Area, AreaChart, Bar, BarChart, Pie, PieChart } from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table'
import { SectionFade } from '@/components/ui/section-fade'

const areaData = [
  { name: 'Mon', value: 24 }, { name: 'Tue', value: 38 }, { name: 'Wed', value: 30 },
  { name: 'Thu', value: 52 }, { name: 'Fri', value: 44 }, { name: 'Sat', value: 62 }, { name: 'Sun', value: 72 },
]
const barData = [
  { name: 'Product', value: 42 }, { name: 'Support', value: 28 }, { name: 'UX', value: 35 }, { name: 'Delivery', value: 20 },
]
const pieData = [
  { name: 'positive', value: 58, fill: 'var(--color-positive)' },
  { name: 'neutral', value: 27, fill: 'var(--color-neutral)' },
  { name: 'negative', value: 15, fill: 'var(--color-negative)' },
]
const areaConfig = { value: { label: 'Feedback', color: '#60A5FA' } }
const barConfig = { value: { label: 'Mentions', color: '#34D399' } }
const pieConfig = { positive: { label: 'Positive', color: '#34D399' }, neutral: { label: 'Neutral', color: '#60A5FA' }, negative: { label: 'Negative', color: '#F87171' } }

function GridCard({ className = '', eyebrow, title, children }) {
  return (
    <Card className={`h-full overflow-hidden border-white/[0.08] bg-[#0B0B0B] shadow-none ${className}`}>
      <CardContent className="flex h-full flex-col p-5 sm:p-6">
        <div className="mb-4">
          <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>
          <h3 className="mt-2 text-[20px] font-medium leading-7 tracking-[-0.02em] text-foreground">{title}</h3>
        </div>
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </CardContent>
    </Card>
  )
}

export function PlatformShowcase() {
  return (
    <section id="platform" className="relative overflow-hidden bg-background">
      <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-[760px] text-center">
          <motion.p initial={{ opacity: 0, y: 24, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="text-[12px] tracking-[0.2em] text-muted-foreground">
            THE FEEDBACKIQ PLATFORM
          </motion.p>
          <motion.h2 initial={{ opacity: 0, y: 24, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2 }} transition={{ duration: 0.7, delay: 0.04, ease: [0.22, 1, 0.36, 1] }} className="mt-5 text-[clamp(2rem,4.8vw,3.9rem)] font-semibold leading-[1] tracking-[-0.045em] text-foreground">
            Everything your customers say.
            <span className="block text-muted-foreground">Finally, in perspective.</span>
          </motion.h2>
          <motion.p initial={{ opacity: 0, y: 24, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2 }} transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }} className="mx-auto mt-5 max-w-[640px] text-[16px] leading-8 text-muted-foreground">
            Bring customer conversations, patterns, and product signals together in one place.
          </motion.p>
        </div>

        <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2 }} transition={{ duration: 0.6 }} className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 xl:[grid-template-rows:640px]">
          <div className="xl:h-[640px]">
            <GridCard eyebrow="Overview" title="Feedback overview">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Total', value: '2,418', valueClass: 'text-blue-300', labelClass: 'text-blue-300/70', borderClass: 'border-blue-400/15 bg-blue-400/[0.04]' },
                  { label: 'Analyzed', value: '2,196', valueClass: 'text-foreground', labelClass: 'text-muted-foreground', borderClass: 'border-white/[0.06] bg-white/[0.02]' },
                  { label: 'Positive', value: '58%', valueClass: 'text-emerald-300', labelClass: 'text-emerald-300/70', borderClass: 'border-emerald-400/15 bg-emerald-400/[0.04]' },
                  { label: 'Negative', value: '15%', valueClass: 'text-red-300', labelClass: 'text-red-300/70', borderClass: 'border-red-400/15 bg-red-400/[0.04]' },
                ].map((item) => (
                  <div key={item.label} className={`rounded-xl border p-3 ${item.borderClass}`}>
                    <p className={`text-[11px] ${item.labelClass}`}>{item.label}</p>
                    <p className={`mt-2 text-2xl font-semibold tracking-tight ${item.valueClass}`}>{item.value}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex-1">
                <ChartContainer config={areaConfig} className="h-[190px] w-full min-h-0 aspect-auto sm:h-[220px] xl:h-[260px]">
                  <AreaChart data={areaData} margin={{ left: -10, right: 0, top: 10, bottom: 0 }}>
                    <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="var(--color-value)" stopOpacity={0.32} /><stop offset="95%" stopColor="var(--color-value)" stopOpacity={0} /></linearGradient></defs>
                    <Area type="natural" dataKey="value" stroke="var(--color-value)" fill="url(#g1)" strokeWidth={2.2} activeDot={{ r: 4, fill: '#fff' }} />
                    <ChartTooltip cursor={{ stroke: '#333' }} content={<ChartTooltipContent hideLabel />} />
                  </AreaChart>
                </ChartContainer>
              </div>
            </GridCard>
          </div>

          <div className="grid gap-4 xl:h-[640px] xl:grid-rows-2">
            <GridCard eyebrow="Analysis" title="AI analysis">
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06]"><IconRobot className="h-4 w-4 text-foreground" /></div><div><p className="text-sm font-medium text-foreground">AI summary</p><p className="text-xs text-muted-foreground">Themes & sentiment</p></div></div>
                  <Badge variant="secondary" className="border-emerald-400/20 bg-emerald-400/10 font-normal text-emerald-300">Active</Badge>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06]"><IconSearch className="h-4 w-4 text-foreground" /></div><div><p className="text-sm font-medium text-foreground">Issue detection</p><p className="text-xs text-muted-foreground">Repeated problems</p></div></div>
                  <Badge variant="outline" className="border-blue-400/20 bg-blue-400/10 font-normal text-blue-300">Tracked</Badge>
                </div>
              </div>
            </GridCard>

            <GridCard eyebrow="Sources" title="Import feedback">
              <div className="space-y-3">
                <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"><IconFileSpreadsheet className="h-5 w-5 text-foreground" /><div className="flex-1"><p className="text-sm font-medium text-foreground">Excel / CSV</p><p className="text-xs text-muted-foreground">Spreadsheet imports</p></div></div>
                <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"><IconMessage className="h-5 w-5 text-foreground" /><div className="flex-1"><p className="text-sm font-medium text-foreground">Customer messages</p><p className="text-xs text-muted-foreground">Reviews & feedback</p></div></div>
                <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"><IconFileText className="h-5 w-5 text-foreground" /><div className="flex-1"><p className="text-sm font-medium text-foreground">Documents</p><p className="text-xs text-muted-foreground">Structured records</p></div></div>
              </div>
            </GridCard>
          </div>

          <div className="grid gap-4 xl:h-[640px] xl:grid-rows-3">
            <GridCard eyebrow="Sentiment" title="Customer mood">
              <div className="flex items-center gap-4">
                <ChartContainer config={pieConfig} className="h-[96px] w-[96px] min-h-0 aspect-square sm:h-[110px] sm:w-[110px]">
                  <PieChart><ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} /><Pie data={pieData} dataKey="value" nameKey="name" innerRadius={34} outerRadius={50} strokeWidth={3} stroke="#0B0B0B" /></PieChart>
                </ChartContainer>
                <div className="flex-1 space-y-2 text-sm">
                  <div className="flex items-center justify-between"><span className="text-emerald-300/90">Positive</span><span className="font-medium text-emerald-300">58%</span></div>
                  <div className="flex items-center justify-between"><span className="text-blue-300/90">Neutral</span><span className="font-medium text-blue-300">27%</span></div>
                  <div className="flex items-center justify-between"><span className="text-red-300/90">Negative</span><span className="font-medium text-red-300">15%</span></div>
                </div>
              </div>
            </GridCard>

            <GridCard eyebrow="Categories" title="Top topics">
              <ChartContainer config={barConfig} className="h-[120px] w-full min-h-0 aspect-auto sm:h-[140px]">
                <BarChart data={barData} margin={{ left: -10, right: 0, top: 10, bottom: 0 }} barSize={22}>
                  <Bar dataKey="value" fill="var(--color-value)" radius={[6,6,0,0]} />
                  <ChartTooltip cursor={{ fill: 'rgba(255,255,255,0.03)' }} content={<ChartTooltipContent hideLabel />} />
                </BarChart>
              </ChartContainer>
            </GridCard>

            <GridCard eyebrow="Insights" title="Next actions">
              <div className="space-y-2.5">
                {['Fix checkout OTP flow', 'Improve search speed', 'Review delivery updates'].map((item) => (
                  <div key={item} className="flex items-center gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                    <IconTrendingUp className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm text-foreground/90">{item}</span>
                  </div>
                ))}
              </div>
            </GridCard>
          </div>

          <div className="xl:h-[640px]">
            <GridCard eyebrow="Workspace" title="Recent feedback">
              <Table>
                <TableBody>
                  {[
                    ['Checkout failed after OTP', 'Payment', 'border-red-400/20 bg-red-400/10 text-red-300'],
                    ['Search is too slow', 'Product', 'border-blue-400/20 bg-blue-400/10 text-blue-300'],
                    ['Need dark mode', 'UX', 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'],
                    ['Delivery update late', 'Delivery', 'border-amber-400/20 bg-amber-400/10 text-amber-300'],
                    ['Login took too long', 'Support', 'border-sky-400/20 bg-sky-400/10 text-sky-300'],
                  ].map(([text, cat, tone]) => (
                    <TableRow key={text} className="border-white/[0.06] hover:bg-white/[0.02]">
                      <TableCell className="px-0 py-3.5 text-[13px] text-foreground/90">{text}</TableCell>
                      <TableCell className="px-0 py-3.5 text-right">
                        <Badge variant="outline" className={`rounded-full px-2.5 py-1 font-normal ${tone}`}>{cat}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </GridCard>
          </div>
        </motion.div>
      </div>
      <SectionFade />
    </section>
  )
}
