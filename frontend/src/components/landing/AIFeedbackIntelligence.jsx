import { motion } from 'motion/react'
import { IconBrain, IconCornerDownRight } from '@tabler/icons-react'
import { Cell, Pie, PieChart } from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SectionFade } from '@/components/ui/section-fade'

const sentimentData = [
  { name: 'positive', value: 52, fill: '#34D399' },
  { name: 'neutral', value: 28, fill: '#60A5FA' },
  { name: 'negative', value: 20, fill: '#F87171' },
]

const sentimentConfig = {
  positive: { label: 'Positive', color: '#34D399' },
  neutral: { label: 'Neutral', color: '#60A5FA' },
  negative: { label: 'Negative', color: '#F87171' },
}

const rows = [
  { issue: 'Checkout failed after OTP', theme: 'Checkout', sentiment: 'Negative', sentimentClass: 'border-red-400/20 bg-red-400/10 text-red-300', priority: 'High', priorityClass: 'border-red-400/20 bg-red-400/10 text-red-300' },
  { issue: 'Search results feel slow', theme: 'Search', sentiment: 'Negative', sentimentClass: 'border-red-400/20 bg-red-400/10 text-red-300', priority: 'Medium', priorityClass: 'border-blue-400/20 bg-blue-400/10 text-blue-300' },
  { issue: 'Dark mode requested often', theme: 'UI/UX', sentiment: 'Neutral', sentimentClass: 'border-blue-400/20 bg-blue-400/10 text-blue-300', priority: 'Low', priorityClass: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300' },
]

export function AIFeedbackIntelligence() {
  return (
    <section id="features" className="relative overflow-hidden bg-background">
      <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 sm:py-28">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-end">
          <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
            <p className="text-[12px] tracking-[0.2em] text-muted-foreground">AI FEEDBACK INTELLIGENCE</p>
            <h2 className="mt-5 max-w-[760px] text-[clamp(2.2rem,5vw,4.4rem)] font-semibold leading-[0.96] tracking-[-0.05em] text-foreground">
              Understand what customers mean.
              <span className="block text-muted-foreground">Not just what they said.</span>
            </h2>
          </motion.div>
          <motion.p initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, delay: 0.06, ease: [0.22, 1, 0.36, 1] }} className="max-w-[420px] text-[16px] leading-8 text-muted-foreground lg:justify-self-end">
            FeedbackIQ reads customer feedback, picks up sentiment and themes, and helps your team see what needs attention first.
          </motion.p>
        </div>

        <div className="mt-12 grid gap-4 lg:grid-cols-12 lg:gap-5">
          <motion.div initial={{ opacity: 0, y: 32, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-70px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="lg:col-span-5">
            <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
              <CardContent className="p-6 sm:p-7">
                <div className="flex items-center justify-between gap-4">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">A piece of feedback</p>
                  <Badge variant="outline" className="rounded-full border-white/[0.10] bg-white/[0.02] px-2.5 py-1 text-[10px] font-normal text-muted-foreground">Sample</Badge>
                </div>

                <p className="mt-8 text-[clamp(1.45rem,2.2vw,2rem)] font-medium leading-[1.3] tracking-[-0.03em] text-foreground">
                  “Checkout failed after OTP twice. I finally paid on the third try, but the app felt slow and confusing.”
                </p>

                <div className="mt-8 border-t border-white/[0.08] pt-5">
                  <div className="flex items-center gap-2">
                    <IconBrain className="h-4 w-4 text-blue-300" />
                    <p className="text-[12px] tracking-[0.08em] text-muted-foreground">What FeedbackIQ sees</p>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Badge variant="outline" className="rounded-full border-red-400/20 bg-red-400/10 px-3 py-1.5 text-[11px] font-normal text-red-300">Negative sentiment</Badge>
                    <Badge variant="outline" className="rounded-full border-blue-400/20 bg-blue-400/10 px-3 py-1.5 text-[11px] font-normal text-blue-300">Checkout</Badge>
                    <Badge variant="outline" className="rounded-full border-amber-400/20 bg-amber-400/10 px-3 py-1.5 text-[11px] font-normal text-amber-300">Payment issue</Badge>
                  </div>

                  <div className="mt-5 flex gap-3">
                    <IconCornerDownRight className="mt-1 h-4 w-4 shrink-0 text-white/30" />
                    <p className="text-[14px] leading-7 text-muted-foreground">
                      Payment went through, but repeated OTP failures made checkout frustrating. The main issue is reliability in the payment flow.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 32, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-70px' }} transition={{ duration: 0.7, delay: 0.06, ease: [0.22, 1, 0.36, 1] }} className="lg:col-span-3">
            <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
              <CardHeader className="p-5 pb-0 sm:p-6 sm:pb-0">
                <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Sentiment</p>
                <CardTitle className="mt-3 text-[20px] font-medium tracking-[-0.02em] text-foreground">Overall tone</CardTitle>
              </CardHeader>
              <CardContent className="p-5 sm:p-6">
                <ChartContainer config={sentimentConfig} className="mx-auto h-[170px] w-full max-w-[200px] min-h-0 aspect-square sm:h-[190px] sm:max-w-[220px]">
                  <PieChart>
                    <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                    <Pie data={sentimentData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={82} strokeWidth={4} stroke="#0B0B0B" paddingAngle={3}>
                      {sentimentData.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Pie>
                  </PieChart>
                </ChartContainer>
                <div className="mt-2 space-y-3">
                  {[
                    { label: 'Positive', value: '52%', color: 'text-emerald-300', dot: 'bg-emerald-400' },
                    { label: 'Neutral', value: '28%', color: 'text-blue-300', dot: 'bg-blue-400' },
                    { label: 'Negative', value: '20%', color: 'text-red-300', dot: 'bg-red-400' },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center justify-between text-[13px]">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${item.dot}`} />
                        <span className="text-muted-foreground">{item.label}</span>
                      </div>
                      <span className={`font-medium ${item.color}`}>{item.value}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 32, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-70px' }} transition={{ duration: 0.55, delay: 0.1 }} className="lg:col-span-4">
            <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
              <CardHeader className="p-5 pb-3 sm:p-6 sm:pb-3">
                <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Issues to watch</p>
                <CardTitle className="mt-3 text-[20px] font-medium tracking-[-0.02em] text-foreground">What needs attention</CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-1">
                <Table>
                  <TableHeader>
                    <TableRow className="border-white/[0.08] hover:bg-transparent">
                      <TableHead className="h-10 px-5 text-[11px] font-medium tracking-[0.14em] text-muted-foreground sm:px-6">Issue</TableHead>
                      <TableHead className="h-10 px-4 text-right text-[11px] font-medium tracking-[0.14em] text-muted-foreground">Priority</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.issue} className="border-white/[0.06] hover:bg-white/[0.02]">
                        <TableCell className="px-5 py-4 sm:px-6">
                          <p className="text-[13px] leading-6 text-foreground/90">{row.issue}</p>
                          <div className="mt-2">
                            <Badge variant="outline" className={`rounded-full px-2 py-0.5 text-[10px] font-normal ${row.sentimentClass}`}>{row.sentiment}</Badge>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-4 text-right align-top">
                          <Badge variant="outline" className={`rounded-full px-2.5 py-1 text-[10px] font-normal ${row.priorityClass}`}>{row.priority}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </div>
      <SectionFade />
    </section>
  )
}
