import { motion } from 'motion/react'
import { PolarAngleAxis, PolarGrid, Radar, RadarChart } from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SectionFade } from '@/components/ui/section-fade'

const issueData = [
  { name: 'Checkout', value: 38, fill: '#F87171' },
  { name: 'Search', value: 29, fill: '#60A5FA' },
  { name: 'Delivery', value: 22, fill: '#FBBF24' },
  { name: 'UI/UX', value: 18, fill: '#34D399' },
  { name: 'Performance', value: 14, fill: '#A78BFA' },
]

const chartConfig = { value: { label: 'Reports', color: '#F87171' } }

const rows = [
  { issue: 'OTP fails during checkout', area: 'Checkout', volume: 'High', volumeClass: 'border-red-400/20 bg-red-400/10 text-red-300' },
  { issue: 'Search results are slow', area: 'Search', volume: 'High', volumeClass: 'border-red-400/20 bg-red-400/10 text-red-300' },
  { issue: 'Delivery updates arrive late', area: 'Delivery', volume: 'Medium', volumeClass: 'border-amber-400/20 bg-amber-400/10 text-amber-300' },
  { issue: 'Dark mode request', area: 'UI/UX', volume: 'Low', volumeClass: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300' },
]

export function ProductInsights() {
  return (
    <section className="relative overflow-hidden bg-background">
      <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 sm:py-28">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:items-end">
          <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
            <p className="text-[12px] tracking-[0.2em] text-muted-foreground">PRODUCT INSIGHTS</p>
            <h2 className="mt-5 max-w-[760px] text-[clamp(2.2rem,5vw,4.4rem)] font-semibold leading-[0.96] tracking-[-0.05em] text-foreground">
              Find the problems
              <span className="block text-muted-foreground">worth fixing first.</span>
            </h2>
          </motion.div>
          <motion.p initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, delay: 0.06, ease: [0.22, 1, 0.36, 1] }} className="max-w-[460px] text-[16px] leading-8 text-muted-foreground lg:justify-self-end">
            See where customers struggle most, and turn repeated complaints into a clear list of what to fix next.
          </motion.p>
        </div>

        <div className="mt-10 grid gap-4 lg:grid-cols-12 lg:gap-5">
          <motion.div initial={{ opacity: 0, y: 32, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-70px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="lg:col-span-3">
            <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
              <CardContent className="p-5 sm:p-6">
                <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">At a glance</p>
                <h3 className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-foreground">Issue load</h3>
                <div className="mt-8 space-y-5">
                  <div className="border-b border-white/[0.08] pb-5">
                    <p className="text-[13px] text-muted-foreground">Top area</p>
                    <p className="mt-2 text-[1.8rem] font-semibold tracking-[-0.03em] text-red-300">Checkout</p>
                  </div>
                  <div className="border-b border-white/[0.08] pb-5">
                    <p className="text-[13px] text-muted-foreground">High priority</p>
                    <p className="mt-2 text-[1.8rem] font-semibold tracking-[-0.03em] text-foreground">2 issues</p>
                  </div>
                  <div>
                    <p className="text-[13px] text-muted-foreground">Needs review</p>
                    <p className="mt-2 text-[1.8rem] font-semibold tracking-[-0.03em] text-blue-300">4 total</p>
                  </div>
                </div>
                <Badge variant="outline" className="mt-6 w-fit rounded-full border-white/[0.10] bg-transparent px-2.5 py-1 text-[10px] font-normal text-muted-foreground">Sample preview</Badge>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 32, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-70px' }} transition={{ duration: 0.55, delay: 0.04 }} className="lg:col-span-4">
            <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
              <CardContent className="p-5 sm:p-6">
                <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Issue areas</p>
                <h3 className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-foreground">Where complaints cluster</h3>
                <div className="mt-6">
                  <ChartContainer config={chartConfig} className="h-[200px] w-full min-h-0 aspect-auto sm:h-[240px] lg:h-[280px]">
                    <RadarChart data={issueData} outerRadius="72%">
                      <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                      <PolarGrid stroke="#2A2A2A" />
                      <PolarAngleAxis dataKey="name" tick={{ fill: '#A3A3A3', fontSize: 11 }} />
                      <Radar dataKey="value" fill="#F87171" fillOpacity={0.22} stroke="#F87171" strokeWidth={2} />
                    </RadarChart>
                  </ChartContainer>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 32, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-70px' }} transition={{ duration: 0.55, delay: 0.08 }} className="lg:col-span-5">
            <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
              <CardContent className="p-0">
                <div className="p-5 sm:p-6">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Top issues</p>
                  <h3 className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-foreground">What customers keep reporting</h3>
                </div>
                <div className="overflow-x-auto border-t border-white/[0.08]">
                  <Table className="min-w-[520px]">
                    <TableHeader>
                      <TableRow className="border-white/[0.08] hover:bg-transparent">
                        <TableHead className="h-10 px-5 text-[11px] font-medium tracking-[0.14em] text-muted-foreground sm:px-6">Issue</TableHead>
                        <TableHead className="h-10 px-4 text-[11px] font-medium tracking-[0.14em] text-muted-foreground">Area</TableHead>
                        <TableHead className="h-10 px-4 text-right text-[11px] font-medium tracking-[0.14em] text-muted-foreground">Volume</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((row) => (
                        <TableRow key={row.issue} className="border-white/[0.06] hover:bg-white/[0.02]">
                          <TableCell className="px-5 py-3.5 text-[13px] text-foreground/90 sm:px-6">{row.issue}</TableCell>
                          <TableCell className="px-4 py-3.5 text-[13px] text-muted-foreground">{row.area}</TableCell>
                          <TableCell className="px-4 py-3.5 text-right">
                            <Badge variant="outline" className={`rounded-full px-2.5 py-1 text-[10px] font-normal ${row.volumeClass}`}>{row.volume}</Badge>
                          </TableCell>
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
