import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { IconArrowRight, IconBrandGithub } from '@tabler/icons-react'

const productLinks = [
  { label: 'Platform', href: '#platform' },
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#workflow' },
  { label: 'FAQ', href: '#faq' },
]

export function FinalCtaFooter() {
  return (
    <>
      <section className="relative overflow-hidden bg-background">
        <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 sm:py-28">
          <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="border-t border-white/[0.08] pt-12">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
              <div>
                <p className="text-[12px] tracking-[0.2em] text-muted-foreground">GET STARTED</p>
                <h2 className="mt-5 max-w-[820px] text-[clamp(2.2rem,5.5vw,4.8rem)] font-semibold leading-[0.96] tracking-[-0.05em] text-foreground">
                  Turn feedback into
                  <span className="block text-muted-foreground">your next good decision.</span>
                </h2>
                <p className="mt-6 max-w-[560px] text-[16px] leading-8 text-muted-foreground">
                  Bring your customer feedback into one place, understand what matters, and move forward with clarity.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row lg:flex-col lg:items-start">
                <Link to="/register" className="group inline-flex items-center justify-center gap-2 rounded-full bg-[#FFFFFF] px-7 py-3.5 text-[15px] font-medium text-black transition-all duration-200 hover:bg-[#EAEAEA]">
                  Start analyzing
                  <IconArrowRight size={16} className="transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
                <Link to="/login" className="inline-flex items-center justify-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.02] px-7 py-3.5 text-[15px] font-medium text-white transition-all duration-200 hover:bg-white/[0.06] hover:border-white/[0.22]">
                  Sign in
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <footer className="relative overflow-hidden bg-black">
        <div className="mx-auto max-w-[1400px] px-5 pt-10 sm:px-8 sm:pt-14">
          <div className="grid gap-8 border-t border-white/[0.08] pt-8 lg:grid-cols-12 lg:gap-8">
            <div className="lg:col-span-4">
              <div className="flex items-center gap-2.5">
                <img src="/Brandlogo.svg" alt="FeedbackIQ logo" className="h-9 w-auto" />
                <img src="/Brandname.svg" alt="FeedbackIQ" className="h-6 w-auto" />
              </div>
              <p className="mt-4 max-w-[320px] text-[14px] leading-7 text-muted-foreground">
                Customer feedback, made clear.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/register" className="inline-flex items-center gap-2 rounded-xl border border-white/[0.12] bg-[#FFFFFF] px-4 py-3 text-[13px] font-medium text-black transition-colors hover:bg-[#EAEAEA]">
                  Get started
                  <IconArrowRight size={14} />
                </Link>
                <a href="https://github.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.03] px-4 py-3 text-[13px] text-[#D4D4D4] transition-colors hover:bg-white/[0.06] hover:text-white">
                  <IconBrandGithub size={16} />
                  GitHub
                </a>
              </div>
            </div>

            <div className="lg:col-span-8">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0B] p-4">
                  <p className="text-[11px] tracking-[0.16em] text-muted-foreground">PRODUCT</p>
                  <div className="mt-4 divide-y divide-white/[0.06] border-y border-white/[0.06]">
                    {productLinks.map((item) => (
                      <a key={item.label} href={item.href} className="flex items-center justify-between py-3 text-[14px] text-[#D4D4D4] transition-colors hover:text-white">
                        <span>{item.label}</span>
                        <IconArrowRight size={14} className="text-white/25" />
                      </a>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0B] p-4">
                  <p className="text-[11px] tracking-[0.16em] text-muted-foreground">ACCOUNT</p>
                  <div className="mt-4 divide-y divide-white/[0.06] border-y border-white/[0.06]">
                    <Link to="/login" className="flex items-center justify-between py-3 text-[14px] text-[#D4D4D4] transition-colors hover:text-white">
                      <span>Sign in</span>
                      <IconArrowRight size={14} className="text-white/25" />
                    </Link>
                    <Link to="/register" className="flex items-center justify-between py-3 text-[14px] text-[#D4D4D4] transition-colors hover:text-white">
                      <span>Create account</span>
                      <IconArrowRight size={14} className="text-white/25" />
                    </Link>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0B] p-4">
                  <p className="text-[11px] tracking-[0.16em] text-muted-foreground">CONTACT</p>
                  <div className="mt-4 divide-y divide-white/[0.06] border-y border-white/[0.06]">
                    <a href="https://github.com" target="_blank" rel="noreferrer" className="flex items-center justify-between py-3 text-[14px] text-[#D4D4D4] transition-colors hover:text-white">
                      <span className="inline-flex items-center gap-2"><IconBrandGithub size={15} /> GitHub</span>
                      <IconArrowRight size={14} className="text-white/25" />
                    </a>
                    <a href="#faq" className="flex items-center justify-between py-3 text-[14px] text-[#D4D4D4] transition-colors hover:text-white">
                      <span>FAQ</span>
                      <IconArrowRight size={14} className="text-white/25" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-3 border-t border-white/[0.08] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[12px] text-muted-foreground">© 2026 FeedbackIQ. All rights reserved.</p>
            <p className="text-[12px] text-muted-foreground">Built for clear product decisions.</p>
          </div>

          <div className="mt-10 overflow-hidden pb-4 sm:mt-14">
            <img src="/Brandname.svg" alt="FeedbackIQ" className="mx-auto w-full max-w-[1200px] opacity-[0.08] select-none" />
          </div>
        </div>
      </footer>
    </>
  )
}
