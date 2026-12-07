import { motion } from 'motion/react'
import { IconPlus } from '@tabler/icons-react'
import { SectionFade } from '@/components/ui/section-fade'

const faqs = [
  { q: 'What kind of feedback can I import?', a: 'You can import customer feedback from CSV and Excel files. FeedbackIQ helps map different column names into a standard structure before analysis.' },
  { q: 'Does FeedbackIQ use real AI?', a: 'Yes. FeedbackIQ is built to use Gemini for AI-powered feedback analysis. The product is designed around real analysis, not fake generated responses.' },
  { q: 'Can it detect sentiment and themes?', a: 'Yes. FeedbackIQ analyzes feedback to identify sentiment, recurring themes, and issues so teams can understand what customers are saying.' },
  { q: 'Is my data mixed with other products?', a: 'No. Your imported feedback is kept separate. Public datasets like CFPB are used separately for model training workflows, not mixed into your business feedback.' },
  { q: 'Do I need a complex setup to start?', a: 'No. You can start by importing a file and reviewing the mapped structure. The goal is to make feedback useful without a heavy setup.' },
]

export function FaqSection() {
  return (
    <section id="faq" className="relative overflow-hidden bg-background">
      <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 sm:py-28">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
          <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="lg:col-span-4">
            <p className="text-[12px] tracking-[0.2em] text-muted-foreground">FAQ</p>
            <h2 className="mt-5 text-[clamp(2rem,4.5vw,3.8rem)] font-semibold leading-[1] tracking-[-0.045em] text-foreground">
              Questions,
              <span className="block text-muted-foreground">answered.</span>
            </h2>
            <p className="mt-6 max-w-[360px] text-[16px] leading-8 text-muted-foreground">
              A few common things people ask before getting started.
            </p>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, delay: 0.06, ease: [0.22, 1, 0.36, 1] }} className="lg:col-span-8">
            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
              {faqs.map((faq, i) => (
                <details key={faq.q} className="group py-5 sm:py-6" open={i === 0}>
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-6 text-left [&::-webkit-details-marker]:hidden">
                    <div className="flex gap-4">
                      <span className="pt-0.5 text-[12px] tracking-[0.12em] text-muted-foreground">0{i + 1}</span>
                      <span className="text-[17px] font-medium leading-7 tracking-[-0.01em] text-foreground sm:text-[18px]">{faq.q}</span>
                    </div>
                    <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.03] text-muted-foreground transition-transform duration-200 group-open:rotate-45">
                      <IconPlus className="h-4 w-4" />
                    </span>
                  </summary>
                  <p className="mt-4 max-w-[720px] pl-10 text-[15px] leading-8 text-muted-foreground">{faq.a}</p>
                </details>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
      <SectionFade />
    </section>
  )
}
