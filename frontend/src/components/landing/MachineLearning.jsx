import { motion } from 'motion/react'
import { IconCheck } from '@tabler/icons-react'
import { CartesianGrid, Line, LineChart, RadialBar, RadialBarChart, XAxis, YAxis } from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table'
import { SectionFade } from '@/components/ui/section-fade'

const qualityData = [
  { batch: 'B1', baseline: 62, model: 68 },
  { batch: 'B2', baseline: 63, model: 71 },
  { batch: 'B3', baseline: 64, model: 74 },
  { batch: 'B4', baseline: 64, model: 76 },
  { batch: 'B5', baseline: 65, model: 79 },
]

const confidenceData = [
  { name: 'Precision', value: 78, fill: '#34D399' },
  { name: 'Recall', value: 72, fill: '#60A5FA' },
  { name: 'Coverage', value: 84, fill: '#A78BFA' },
]

const lineConfig = {
  baseline: { label: 'Baseline', color: '#71717A' },
  model: { label: 'Model', color: '#34D399' },
}
const radialConfig = { value: { label: 'Score' } }

export function MachineLearning() {
  return (
    <section className="relative overflow-hidden bg-background">
      <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 sm:py-28">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:items-end">
          <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
            <p className="text-[12px] tracking-[0.2em] text-muted-foreground">MACHINE LEARNING</p>
            <h2 className="mt-5 max-w-[760px] text-[clamp(2.2rem,5vw,4.4rem)] font-semibold leading-[0.96] tracking-[-0.05em] text-foreground">
              Gets smarter
              <span className="block text-muted-foreground">with real feedback.</span>
            </h2>
          </motion.div>
          <motion.p initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, delay: 0.06, ease: [0.22, 1, 0.36, 1] }} className="max-w-[460px] text-[16px] leading-8 text-muted-foreground lg:justify-self-end">
            FeedbackIQ uses machine learning to help classify and prioritize feedback. It learns from real labeled data and is checked against a baseline.
          </motion.p>
        </div>

        <div className="mt-10 grid gap-4 lg:grid-cols-12 lg:gap-5">
          <motion.div initial={{ opacity: 0, y: 32, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-70px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="lg:col-span-3">
            <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
              <CardContent className="p-5 sm:p-6">
                <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">How it’s handled</p>
                <h3 className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-foreground">Measured, not guessed.</h3>
                <div className="mt-6 space-y-4">
                  {[
                    ['Real labeled data', 'Training only with enough real labeled feedback.'],
                    ['Baseline comparison', 'Checked against a simple baseline.'],
                    ['No fake claims', 'No synthetic production metrics.'],
                  ].map(([title, text]) => (
                    <div key={title} className="border-t border-white/[0.08] pt-4">
                      <div className="flex items-center gap-2">
                        <IconCheck className="h-4 w-4 text-emerald-300" />
                        <p className="text-[13px] font-medium text-foreground">{title}</p>
                      </div>
                      <p className="mt-1.5 text-[13px] leading-6 text-muted-foreground">{text}</p>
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
                    <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Model quality</p>
                    <h3 className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-foreground">Improving over baseline</h3>
                  </div>
                  <div className="flex items-center gap-4 text-[12px] text-muted-foreground">
                    <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-zinc-500" />Baseline</span>
                    <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400" />Model</span>
                  </div>
                </div>
                <div className="mt-6">
                  <ChartContainer config={lineConfig} className="h-[200px] w-full min-h-0 aspect-auto sm:h-[240px] lg:h-[280px]">
                    <LineChart data={qualityData} margin={{ left: -10, right: 10, top: 10, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="#1f1f1f" />
                      <XAxis dataKey="batch" tickLine={false} axisLine={false} tickMargin={10} tick={{ fill: '#777', fontSize: 12 }} />
                      <YAxis tickLine={false} axisLine={false} tick={{ fill: '#777', fontSize: 12 }} width={32} />
                      <ChartTooltip cursor={{ stroke: '#333' }} content={<ChartTooltipContent />} />
                      <Line type="natural" dataKey="baseline" stroke="#71717A" strokeWidth={2} dot={false} strokeDasharray="5 5" />
                      <Line type="natural" dataKey="model" stroke="#34D399" strokeWidth={2.4} dot={{ fill: '#34D399', r: 3 }} activeDot={{ r: 5 }} />
                    </LineChart>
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
                    <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Evaluation</p>
                    <h3 className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-foreground">Quality signals</h3>
                  </div>
                  <Badge variant="outline" className="rounded-full border-white/[0.10] bg-transparent px-2.5 py-1 text-[10px] font-normal text-muted-foreground">Sample</Badge>
                </div>
                <div className="mt-5">
                  <ChartContainer config={radialConfig} className="mx-auto h-[160px] w-full max-w-[200px] min-h-0 aspect-square sm:h-[180px] sm:max-w-[220px]">
                    <RadialBarChart data={confidenceData} innerRadius={30} outerRadius={85} barSize={10} startAngle={90} endAngle={-270}>
                      <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel nameKey="name" />} />
                      <RadialBar dataKey="value" background={{ fill: '#1a1a1a' }} cornerRadius={8} />
                    </RadialBarChart>
                  </ChartContainer>
                </div>
                <div className="mt-4 overflow-hidden rounded-xl border border-white/[0.08]">
                  <Table>
                    <TableBody>
                      {confidenceData.map((row) => (
                        <TableRow key={row.name} className="border-white/[0.06] hover:bg-white/[0.02]">
                          <TableCell className="px-4 py-3 text-[13px] text-muted-foreground">{row.name}</TableCell>
                          <TableCell className="px-4 py-3 text-right text-[13px] font-medium text-foreground">{row.value}%</TableCell>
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
