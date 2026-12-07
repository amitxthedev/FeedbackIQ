import { motion } from 'motion/react'
import { Area, AreaChart, CartesianGrid, RadialBar, RadialBarChart, XAxis } from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SectionFade } from '@/components/ui/section-fade'

const trend = [
  { day: 'Mon', positive: 42, neutral: 24, negative: 12 },
  { day: 'Tue', positive: 48, neutral: 22, negative: 14 },
  { day: 'Wed', positive: 45, neutral: 26, negative: 18 },
  { day: 'Thu', positive: 58, neutral: 20, negative: 15 },
  { day: 'Fri', positive: 62, neutral: 18, negative: 11 },
  { day: 'Sat', positive: 55, neutral: 21, negative: 13 },
  { day: 'Sun', positive: 66, neutral: 19, negative: 10 },
]

const radial = [
  { name: 'Positive', value: 62, fill: '#34D399' },
  { name: 'Neutral', value: 24, fill: '#60A5FA' },
  { name: 'Negative', value: 14, fill: '#F87171' },
]

const areaConfig = {
  positive: { label: 'Positive', color: '#34D399' },
  neutral: { label: 'Neutral', color: '#60A5FA' },
  negative: { label: 'Negative', color: '#F87171' },
}

const radialConfig = {
  value: { label: 'Share' },
  Positive: { label: 'Positive', color: '#34D399' },
  Neutral: { label: 'Neutral', color: '#60A5FA' },
  Negative: { label: 'Negative', color: '#F87171' },
}

const rows = [
  { label: 'Positive', value: '62%', change: 'Up', color: 'text-emerald-300', badge: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300' },
  { label: 'Neutral', value: '24%', change: 'Stable', color: 'text-blue-300', badge: 'border-blue-400/20 bg-blue-400/10 text-blue-300' },
  { label: 'Negative', value: '14%', change: 'Down', color: 'text-red-300', badge: 'border-red-400/20 bg-red-400/10 text-red-300' },
]

export function SentimentAnalytics() {
  return (
    <section id="insights" className="relative overflow-hidden bg-background">
      <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 sm:py-28">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-end">
          <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
            <p className="text-[12px] tracking-[0.2em] text-muted-foreground">SENTIMENT ANALYTICS</p>
            <h2 className="mt-5 max-w-[760px] text-[clamp(2.2rem,5vw,4.4rem)] font-semibold leading-[0.96] tracking-[-0.05em] text-foreground">
              See the mood behind
              <span className="block text-muted-foreground">every message.</span>
            </h2>
          </motion.div>
          <motion.p initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, delay: 0.06, ease: [0.22, 1, 0.36, 1] }} className="max-w-[420px] text-[16px] leading-8 text-muted-foreground lg:justify-self-end">
            Know when customers are happy, confused, or frustrated — and see how that changes over time.
          </motion.p>
        </div>

        <div className="mt-10 grid gap-4 lg:grid-cols-12 lg:gap-5">
          <motion.div initial={{ opacity: 0, y: 32, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-70px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="lg:col-span-3">
            <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
              <CardContent className="p-5 sm:p-6">
                <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Overall split</p>
                <h3 className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-foreground">This week</h3>

                <ChartContainer config={radialConfig} className="mx-auto mt-5 h-[170px] w-full max-w-[200px] min-h-0 aspect-square sm:h-[200px] sm:max-w-[220px]">
                  <RadialBarChart data={radial} innerRadius={35} outerRadius={90} barSize={10} startAngle={90} endAngle={-270}>
                    <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel nameKey="name" />} />
                    <RadialBar dataKey="value" background={{ fill: '#1a1a1a' }} cornerRadius={8} />
                  </RadialBarChart>
                </ChartContainer>

                <div className="mt-4 space-y-3">
                  {rows.map((row) => (
                    <div key={row.label} className="flex items-center justify-between text-[13px]">
                      <span className="text-muted-foreground">{row.label}</span>
                      <span className={`font-medium ${row.color}`}>{row.value}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 32, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-70px' }} transition={{ duration: 0.55, delay: 0.04 }} className="lg:col-span-6">
            <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
              <CardContent className="p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Sentiment over time</p>
                    <h3 className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-foreground">How the tone shifts</h3>
                  </div>
                  <div className="flex items-center gap-4 text-[12px] text-muted-foreground">
                    <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400" />Positive</span>
                    <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-blue-400" />Neutral</span>
                    <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-red-400" />Negative</span>
                  </div>
                </div>
                <div className="mt-6">
                  <ChartContainer config={areaConfig} className="h-[200px] w-full min-h-0 aspect-auto sm:h-[240px] lg:h-[280px]">
                    <AreaChart data={trend} margin={{ left: -10, right: 0, top: 10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="sentPos2" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#34D399" stopOpacity={0.28} /><stop offset="95%" stopColor="#34D399" stopOpacity={0} /></linearGradient>
                        <linearGradient id="sentNeu2" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#60A5FA" stopOpacity={0.18} /><stop offset="95%" stopColor="#60A5FA" stopOpacity={0} /></linearGradient>
                        <linearGradient id="sentNeg2" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#F87171" stopOpacity={0.18} /><stop offset="95%" stopColor="#F87171" stopOpacity={0} /></linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="#1f1f1f" />
                      <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={10} tick={{ fill: '#777', fontSize: 12 }} />
                      <ChartTooltip cursor={{ stroke: '#333' }} content={<ChartTooltipContent />} />
                      <Area type="natural" dataKey="negative" stroke="#F87171" fill="url(#sentNeg2)" strokeWidth={2} />
                      <Area type="natural" dataKey="neutral" stroke="#60A5FA" fill="url(#sentNeu2)" strokeWidth={2} />
                      <Area type="natural" dataKey="positive" stroke="#34D399" fill="url(#sentPos2)" strokeWidth={2.2} />
                    </AreaChart>
                  </ChartContainer>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 32, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-70px' }} transition={{ duration: 0.55, delay: 0.08 }} className="lg:col-span-3">
            <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
              <CardContent className="p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Breakdown</p>
                    <h3 className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-foreground">Details</h3>
                  </div>
                  <Badge variant="outline" className="rounded-full border-white/[0.10] bg-transparent px-2.5 py-1 text-[10px] font-normal text-muted-foreground">Sample</Badge>
                </div>

                <div className="mt-5 overflow-hidden rounded-xl border border-white/[0.08]">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-white/[0.08] hover:bg-transparent">
                        <TableHead className="h-10 px-4 text-[11px] font-medium tracking-[0.12em] text-muted-foreground">Type</TableHead>
                        <TableHead className="h-10 px-4 text-right text-[11px] font-medium tracking-[0.12em] text-muted-foreground">Share</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((row) => (
                        <TableRow key={row.label} className="border-white/[0.06] hover:bg-white/[0.02]">
                          <TableCell className="px-4 py-3">
                            <p className="text-[13px] text-foreground/90">{row.label}</p>
                            <Badge variant="outline" className={`mt-2 rounded-full px-2 py-0.5 text-[10px] font-normal ${row.badge}`}>{row.change}</Badge>
                          </TableCell>
                          <TableCell className={`px-4 py-3 text-right text-[15px] font-medium ${row.color}`}>{row.value}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </div>
      <SectionFade />
    </section>
  )
}
