import { motion } from 'motion/react'
import { IconFileUpload, IconBrain, IconChartBar, IconCircleCheck } from '@tabler/icons-react'
import { Card, CardContent } from '@/components/ui/card'
import { SectionFade } from '@/components/ui/section-fade'

const steps = [
  { num: '01', icon: IconFileUpload, title: 'Bring feedback in', text: 'Import feedback from CSV or Excel files, even when the format is messy.', color: 'text-blue-300', bg: 'border-blue-400/20 bg-blue-400/10', line: 'from-blue-400/60' },
  { num: '02', icon: IconBrain, title: 'Analyze with AI', text: 'FeedbackIQ reads each message to detect sentiment, themes, and key issues.', color: 'text-emerald-300', bg: 'border-emerald-400/20 bg-emerald-400/10', line: 'from-emerald-400/60' },
  { num: '03', icon: IconChartBar, title: 'See the patterns', text: 'Dashboards and charts show what customers feel and what keeps coming up.', color: 'text-amber-300', bg: 'border-amber-400/20 bg-amber-400/10', line: 'from-amber-400/60' },
  { num: '04', icon: IconCircleCheck, title: 'Act with clarity', text: 'Use the insights to prioritize fixes and make better product decisions.', color: 'text-violet-300', bg: 'border-violet-400/20 bg-violet-400/10', line: 'from-violet-400/60' },
]

export function HowItWorks() {
  return (
    <section id="workflow" className="relative overflow-hidden bg-background">
      <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 sm:py-28">
        <div className="mx-auto max-w-[760px] text-center">
          <motion.p initial={{ opacity: 0, y: 24, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="text-[12px] tracking-[0.2em] text-muted-foreground">
            HOW IT WORKS
          </motion.p>
          <motion.h2 initial={{ opacity: 0, y: 24, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, delay: 0.04, ease: [0.22, 1, 0.36, 1] }} className="mt-5 text-[clamp(2.2rem,5vw,4.2rem)] font-semibold leading-[0.97] tracking-[-0.05em] text-foreground">
            From raw feedback
            <span className="block text-muted-foreground">to clear decisions.</span>
          </motion.h2>
          <motion.p initial={{ opacity: 0, y: 24, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }} className="mx-auto mt-6 max-w-[620px] text-[16px] leading-8 text-muted-foreground">
            A simple flow that turns messy customer input into something your team can actually use.
          </motion.p>
        </div>

        <div className="relative mt-14">
          <div className="absolute left-0 right-0 top-[34px] hidden h-px bg-white/[0.08] lg:block" />
          <motion.div
            className="absolute left-0 top-[34px] hidden h-px bg-gradient-to-r from-blue-400/70 via-emerald-400/60 to-violet-400/70 lg:block"
            initial={{ width: '0%' }}
            whileInView={{ width: '100%' }}
            viewport={{ once: false, amount: 0.2, margin: '-80px' }}
            transition={{ duration: 1.4, ease: 'easeOut' }}
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {steps.map((step, i) => {
              const Icon = step.icon
              return (
                <motion.div
                  key={step.num}
                  initial={{ opacity: 0, y: 32, scale: 0.96 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: false, amount: 0.2, margin: '-60px' }}
                  transition={{ duration: 0.5, delay: i * 0.1 }}
                  className="relative"
                >
                  <div className="flex items-center gap-4 lg:block">
                    <div className={`relative z-10 flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-2xl border ${step.bg} bg-[#0B0B0B]`}>
                      <Icon className={`h-6 w-6 ${step.color}`} />
                      <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-white/[0.10] bg-black text-[10px] tracking-[0.08em] text-muted-foreground">
                        {i + 1}
                      </span>
                    </div>
                    {i < steps.length - 1 && (
                      <div className="h-px flex-1 bg-white/[0.08] lg:hidden" />
                    )}
                  </div>

                  <Card className="mt-5 border-white/[0.08] bg-[#0B0B0B] shadow-none">
                    <CardContent className="p-5">
                      <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Step {step.num}</p>
                      <h3 className="mt-3 text-[22px] font-medium leading-[1.15] tracking-[-0.02em] text-foreground">{step.title}</h3>
                      <p className="mt-3 text-[14px] leading-7 text-muted-foreground">{step.text}</p>
                    </CardContent>
                  </Card>
                </motion.div>
              )
            })}
          </div>
        </div>
      </div>
      <SectionFade />
    </section>
  )
}
