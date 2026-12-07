import { motion } from 'motion/react'
import { IconClockHour3, IconFileSpreadsheet, IconGitBranch, IconInbox, IconStack2, IconMessage2, IconZoomExclamation, IconTargetArrow } from '@tabler/icons-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { SectionFade } from '@/components/ui/section-fade'

const tones = {
  blue: { icon: 'text-blue-300', iconBg: 'border-blue-400/20 bg-blue-400/10', badge: 'border-blue-400/20 bg-blue-400/[0.08] text-blue-200' },
  red: { icon: 'text-red-300', iconBg: 'border-red-400/20 bg-red-400/10', badge: 'border-red-400/20 bg-red-400/[0.08] text-red-200' },
  green: { icon: 'text-emerald-300', iconBg: 'border-emerald-400/20 bg-emerald-400/10', badge: 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200' },
}

const problems = [
  {
    number: '01',
    tone: 'blue',
    title: 'Fragmented feedback',
    lead: 'Customer input lives in too many places to read clearly.',
    icon: IconStack2,
    tags: [
      { icon: IconFileSpreadsheet, label: 'Spreadsheets' },
      { icon: IconMessage2, label: 'Reviews' },
      { icon: IconInbox, label: 'Support inbox' },
    ],
    points: [
      'Feedback scattered across multiple sources.',
      'Different file formats and structures.',
      'No unified customer view.',
    ],
  },
  {
    number: '02',
    tone: 'red',
    title: 'Hidden patterns',
    lead: 'Important signals disappear inside volume and noise.',
    icon: IconZoomExclamation,
    tags: [
      { icon: IconGitBranch, label: 'Recurring issues' },
      { icon: IconClockHour3, label: 'Manual analysis' },
    ],
    points: [
      'Recurring complaints go unnoticed.',
      'Difficult to identify common issues.',
      'Manual analysis takes too much time.',
    ],
  },
  {
    number: '03',
    tone: 'green',
    title: 'Unclear decisions',
    lead: 'Teams move without a shared picture of what matters.',
    icon: IconTargetArrow,
    tags: [
      { icon: IconTargetArrow, label: 'Priorities' },
      { icon: IconStack2, label: 'Missing context' },
    ],
    points: [
      'Difficult to identify priorities.',
      'Teams lack a clear understanding of customer problems.',
      'Decisions lack sufficient customer context.',
    ],
  },
]

export function ProblemSection() {
  return (
    <section className="relative overflow-hidden bg-background">
      <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 sm:py-28">
        <div className="mx-auto max-w-[820px] text-center">
          <motion.p initial={{ opacity: 0, y: 24, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="text-[12px] tracking-[0.2em] text-muted-foreground">
            THE PROBLEM
          </motion.p>
          <motion.h2 initial={{ opacity: 0, y: 24, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, delay: 0.04, ease: [0.22, 1, 0.36, 1] }} className="mt-5 text-[clamp(2.2rem,5.2vw,4.6rem)] font-semibold leading-[0.97] tracking-[-0.05em] text-foreground">
            Your customers are talking.
            <span className="block text-muted-foreground">But are you really listening?</span>
          </motion.h2>
          <motion.p initial={{ opacity: 0, y: 24, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }} className="mx-auto mt-6 max-w-[700px] text-[16px] leading-8 text-muted-foreground sm:text-[17px]">
            Customer feedback is scattered across spreadsheets, reviews, surveys and support conversations. Important patterns get buried, recurring problems go unnoticed, and product decisions become harder.
          </motion.p>
        </div>

        <div className="mt-14 grid gap-4 lg:grid-cols-12 lg:gap-5">
          {problems.map((problem, index) => {
            const Icon = problem.icon
            const colSpan = index === 0 ? 'lg:col-span-5' : index === 1 ? 'lg:col-span-4' : 'lg:col-span-3'
            return (
              <motion.div
                key={problem.number}
                initial={{ opacity: 0, y: 32, scale: 0.96 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: false, amount: 0.2, margin: '-60px' }}
                transition={{ duration: 0.55, delay: index * 0.07 }}
                className={colSpan}
              >
                <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
                  <CardContent className="flex h-full flex-col p-6 sm:p-7">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{problem.number} / Problem</p>
                        <h3 className={`mt-4 font-medium tracking-[-0.03em] text-foreground ${index === 0 ? 'text-[2rem] leading-[1.08] sm:text-[2.35rem]' : 'text-[1.7rem] leading-[1.12]'}`}>
                          {problem.title}
                        </h3>
                      </div>
                      <motion.div
                        aria-hidden="true"
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${tones[problem.tone].iconBg}`}
                        animate={{ y: [0, -3, 0] }}
                        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut', delay: index * 0.2 }}
                      >
                        <Icon className={`h-5 w-5 ${tones[problem.tone].icon}`} />
                      </motion.div>
                    </div>

                    <p className="mt-5 max-w-[34ch] text-[14px] leading-7 text-muted-foreground sm:text-[15px]">
                      {problem.lead}
                    </p>

                    <div className="mt-6 flex flex-wrap gap-2">
                      {problem.tags.map((tag) => {
                        const TagIcon = tag.icon
                        return (
                          <Badge
                            key={tag.label}
                            variant="outline"
                            className={`gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-normal ${tones[problem.tone].badge}`}
                          >
                            <TagIcon className={`h-3 w-3 ${tones[problem.tone].icon}`} />
                            {tag.label}
                          </Badge>
                        )
                      })}
                    </div>

                    <div className="mt-8 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 sm:p-5">
                      <div className="space-y-0">
                        {problem.points.map((point, pointIndex) => (
                          <div key={point} className={`flex items-start gap-3 py-3 ${pointIndex !== problem.points.length - 1 ? 'border-b border-white/[0.06]' : ''}`}>
                            <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-white/[0.10] bg-black/30 text-[10px] text-muted-foreground">
                              {pointIndex + 1}
                            </span>
                            <p className="text-[14px] leading-7 text-muted-foreground">{point}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )
          })}
        </div>
      </div>
      <SectionFade />
    </section>
  )
}
