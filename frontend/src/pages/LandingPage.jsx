import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Lenis from 'lenis'
import { IconArrowRight, IconBrandGithub, IconMenu2, IconStar, IconX } from '@tabler/icons-react'
import { motion } from 'motion/react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Pie, PieChart, PolarAngleAxis, PolarGrid, Radar as RechartsRadar, RadarChart, XAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { SectionFade } from '@/components/ui/section-fade'
import { PlatformShowcase } from '@/components/landing/PlatformShowcase'
import { ProblemSection } from '@/components/landing/ProblemSection'
import { UniversalDataImport } from '@/components/landing/UniversalDataImport'
import { AIFeedbackIntelligence } from '@/components/landing/AIFeedbackIntelligence'
import { SentimentAnalytics } from '@/components/landing/SentimentAnalytics'
import { ProductInsights } from '@/components/landing/ProductInsights'
import { MachineLearning } from '@/components/landing/MachineLearning'
import { HowItWorks } from '@/components/landing/HowItWorks'
import { FaqSection } from '@/components/landing/FaqSection'
import { FinalCtaFooter } from '@/components/landing/FinalCtaFooter'

const navLinks = [
  { label: 'Platform', href: '#platform' },
  { label: 'Features', href: '#features' },
  { label: 'Insights', href: '#insights' },
  { label: 'How it works', href: '#workflow' },
  { label: 'FAQ', href: '#faq' },
]

const GITHUB_REPO_URL = 'https://github.com'
const GITHUB_REPO_API = '' // e.g. https://api.github.com/repos/owner/repo


const overviewData = [
  { name: 'Mon', value: 20, previous: 14 },
  { name: 'Tue', value: 35, previous: 22 },
  { name: 'Wed', value: 28, previous: 25 },
  { name: 'Thu', value: 48, previous: 30 },
  { name: 'Fri', value: 42, previous: 34 },
  { name: 'Sat', value: 56, previous: 38 },
  { name: 'Sun', value: 62, previous: 44 },
]

const categoryData = [
  { name: 'Product', value: 42, previous: 30 },
  { name: 'Payment', value: 28, previous: 22 },
  { name: 'Support', value: 34, previous: 26 },
  { name: 'Delivery', value: 18, previous: 14 },
  { name: 'UX', value: 24, previous: 20 },
]

const radarData = [
  { metric: 'Product', score: 82, benchmark: 70 },
  { metric: 'Support', score: 68, benchmark: 62 },
  { metric: 'UX', score: 74, benchmark: 66 },
  { metric: 'Delivery', score: 54, benchmark: 58 },
  { metric: 'Payment', score: 61, benchmark: 57 },
]

const pieData = [
  { name: 'positive', value: 42, fill: 'var(--color-positive)' },
  { name: 'neutral', value: 28, fill: 'var(--color-neutral)' },
  { name: 'negative', value: 18, fill: 'var(--color-negative)' },
  { name: 'mixed', value: 12, fill: 'var(--color-mixed)' },
]

const categoryConfig = {
  value: { label: 'Current', color: '#60A5FA' },
  previous: { label: 'Previous', color: '#3F3F46' },
}

const overviewConfig = {
  value: { label: 'Current', color: '#34D399' },
  previous: { label: 'Previous', color: '#3F3F46' },
}

const radarConfig = {
  score: { label: 'Score', color: '#60A5FA' },
  benchmark: { label: 'Benchmark', color: '#71717A' },
}

const pieConfig = {
  positive: { label: 'Positive', color: '#34D399' },
  neutral: { label: 'Neutral', color: '#60A5FA' },
  negative: { label: 'Negative', color: '#F87171' },
  mixed: { label: 'Mixed', color: '#A78BFA' },
}

export default function LandingPage() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [stars, setStars] = useState('102.1k')
  const [activeSection, setActiveSection] = useState('')

  useEffect(() => {
    if (!GITHUB_REPO_API) return undefined
    const controller = new AbortController()
    fetch(GITHUB_REPO_API, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data?.stargazers_count === 'number') setStars(data?.stargazers_count)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!mobileOpen) return undefined
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [mobileOpen])

  useEffect(() => {
    if (!mobileOpen) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [mobileOpen])

  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.1,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1,
    })
    let rafId
    const raf = (time) => {
      lenis.raf(time)
      rafId = requestAnimationFrame(raf)
    }
    rafId = requestAnimationFrame(raf)

    const ids = navLinks.map((l) => l.href.replace('#', ''))
    const onScroll = () => {
      const offset = 140
      let current = ''
      for (const id of ids) {
        const el = document.getElementById(id)
        if (!el) continue
        const rect = el.getBoundingClientRect()
        if (rect.top <= offset && rect.bottom > offset) {
          current = `#${id}`
          break
        }
      }
      setActiveSection(current)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })

    const onClick = (e) => {
      const a = e.target.closest('a[href^="#"]')
      if (!a) return
      const id = a.getAttribute('href')
      const target = id ? document.querySelector(id) : null
      if (!target) return
      e.preventDefault()
      lenis.scrollTo(target, { offset: -20 })
    }
    document.addEventListener('click', onClick)

    return () => {
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('click', onClick)
      cancelAnimationFrame(rafId)
      lenis.destroy()
    }
  }, [])

  return (
    <div className="min-h-screen overflow-x-hidden bg-black text-white">
      <header className="relative z-50 bg-transparent">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black via-black/80 to-transparent" />
        <div className="relative mx-auto flex h-[72px] max-w-[1320px] items-center justify-between gap-4 px-4 sm:h-[80px] sm:px-8 lg:grid lg:grid-cols-[1fr_auto_1fr]">
          <Link to="/" className="inline-flex min-w-0 items-center gap-2.5" onClick={() => setMobileOpen(false)}>
            <img src="/Brandlogo.svg" alt="FeedbackIQ logo" className="h-8 w-auto shrink-0 sm:h-9" />
            <img src="/Brandname.svg" alt="FeedbackIQ" className="h-5 w-auto shrink-0 sm:h-6" />
          </Link>

          <nav className="hidden justify-self-center lg:flex" aria-label="Primary">
            <div className="flex items-center gap-1 rounded-full border border-white/[0.12] bg-white/[0.03] px-2 py-1.5">
              {navLinks.map((item) => {
                const active = activeSection === item.href
                return (
                <a
                  key={item.label}
                  href={item.href}
                  className={`rounded-full px-4 py-2 text-[14px] transition-all duration-200 ease-out hover:bg-white/[0.06] hover:text-white ${active ? 'bg-white/[0.08] text-white' : 'text-[#B3B3B3]'}`}
                >
                  {item.label}
                </a>
                )
              })}
            </div>
          </nav>

          <div className="hidden items-center justify-self-end gap-4 lg:flex">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.03] px-4 py-2 text-[14px] text-[#D4D4D4] transition-all duration-200 ease-out hover:bg-white/[0.06] hover:text-white"
              aria-label="GitHub"
            >
              <IconBrandGithub size={16} />
              <span className="text-[#B3B3B3]">Star</span>
              <span className="inline-flex items-center gap-1 border-l border-white/[0.12] pl-2 text-white">
                <IconStar size={13} className="fill-amber-400 text-amber-400" />
                {stars !== null ? (typeof stars === 'number' ? stars.toLocaleString() : stars) : '?'}
              </span>
            </a>
            <Link to="/login" className="text-[14px] text-[#AFAFAF] transition-colors duration-200 ease-out hover:text-white">
              Sign in
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-full bg-[#FFFFFF] px-5 py-2.5 text-[14px] font-medium text-black transition-all duration-200 ease-out hover:bg-[#EAEAEA]"
            >
              Get started
              <IconArrowRight size={14} />
            </Link>
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.10] bg-white/[0.03] px-2.5 py-2 text-[12px] text-white"
              aria-label="GitHub stars"
            >
              <IconBrandGithub size={15} />
              <IconStar size={12} className="fill-amber-400 text-amber-400" />
              <span className="font-medium">{stars !== null ? (typeof stars === 'number' ? stars.toLocaleString() : stars) : '?'}</span>
            </a>
            <button
              type="button"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.03] text-white/90 transition-colors duration-200 ease-out hover:bg-white/[0.06] hover:text-white"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav"
              onClick={() => setMobileOpen((v) => !v)}
            >
              {mobileOpen ? <IconX size={20} /> : <IconMenu2 size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile sidebar drawer */}
        <div className={`fixed inset-0 z-[60] lg:hidden ${mobileOpen ? 'pointer-events-auto' : 'pointer-events-none'}`} aria-hidden={!mobileOpen}>
          <div
            className={`absolute inset-0 bg-black/60 transition-opacity duration-300 ${mobileOpen ? 'opacity-100' : 'opacity-0'}`}
            onClick={() => setMobileOpen(false)}
          />
          <aside
            id="mobile-nav"
            className={`absolute right-0 top-0 flex h-full w-[min(86vw,340px)] flex-col border-l border-white/[0.08] bg-[#0A0A0A] shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${mobileOpen ? 'translate-x-0' : 'translate-x-full'}`}
          >
            <div className="flex h-[72px] items-center justify-between border-b border-white/[0.08] px-4">
              <div className="flex items-center gap-2.5">
                <img src="/Brandlogo.svg" alt="FeedbackIQ logo" className="h-8 w-auto" />
                <img src="/Brandname.svg" alt="FeedbackIQ" className="h-5 w-auto" />
              </div>
              <button type="button" onClick={() => setMobileOpen(false)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.04] text-white" aria-label="Close menu">
                <IconX size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4">
              <p className="px-2 pb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#777]">Navigation</p>
              <div className="flex flex-col">
                {navLinks.map((item) => {
                  const active = activeSection === item.href
                  return (
                    <a
                      key={item.label}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`rounded-lg px-3 py-3 text-[15px] transition-colors duration-200 ${active ? 'bg-white/[0.06] text-white' : 'text-[#B3B3B3] hover:bg-white/[0.04] hover:text-white'}`}
                    >
                      {item.label}
                    </a>
                  )
                })}
              </div>

              <div className="mt-5 border-t border-white/[0.08] pt-4">
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.12] bg-white/[0.03] px-4 py-3 text-[14px] text-[#D4D4D4] transition-colors duration-200 hover:bg-white/[0.06] hover:text-white"
                >
                  <span className="inline-flex items-center gap-2">
                    <IconBrandGithub size={17} />
                    <span>GitHub</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.10] bg-black/20 px-2.5 py-1 text-white">
                    <IconStar size={13} className="fill-amber-400 text-amber-400" />
                    <span className="text-[12px] font-medium">{stars !== null ? (typeof stars === 'number' ? stars.toLocaleString() : stars) : '?'}</span>
                  </span>
                </a>
              </div>
            </div>

            <div className="border-t border-white/[0.08] px-4 py-4 space-y-3">
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="inline-flex w-full items-center justify-center rounded-full border border-white/[0.12] bg-transparent px-5 py-3 text-[14px] font-medium text-white transition-colors duration-200 hover:bg-white/[0.05]"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileOpen(false)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FFFFFF] px-5 py-3 text-[14px] font-medium text-black transition-colors duration-200 hover:bg-[#EAEAEA]"
              >
                Get started
                <IconArrowRight size={14} />
              </Link>
            </div>
          </aside>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden bg-black">
          <div className="pointer-events-none absolute inset-0 z-0">
            <div className="absolute inset-0 mx-auto grid max-w-[1500px] grid-cols-2 gap-4 px-6 opacity-[0.28] sm:grid-cols-3 lg:grid-cols-4">
              {[
                [
                  { name: 'Sarah M.', role: 'Product Manager', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=96&h=96&q=80', quote: 'Checkout kept failing after OTP. We fixed it after spotting the pattern.', stars: 2, tone: 'border-red-400/20 bg-red-400/[0.06]' },
                  { name: 'Daniel K.', role: 'Operations Lead', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=96&h=96&q=80', quote: 'The new onboarding is much clearer. Great improvement.', stars: 5, tone: 'border-emerald-400/20 bg-emerald-400/[0.06]' },
                  { name: 'Priya S.', role: 'UX Designer', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=96&h=96&q=80', quote: 'Would be nice to have dark mode across all screens.', stars: 4, tone: 'border-blue-400/20 bg-blue-400/[0.06]' },
                  { name: 'Marcus L.', role: 'Mobile User', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=96&h=96&q=80', quote: 'Search feels slow on mobile.', stars: 2, tone: 'border-red-400/20 bg-red-400/[0.06]' },
                ],
                [
                  { name: 'Emma R.', role: 'Support Lead', avatar: 'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?auto=format&fit=crop&w=96&h=96&q=80', quote: 'Love the dashboard, but filters are hard to find.', stars: 3, tone: 'border-blue-400/20 bg-blue-400/[0.06]' },
                  { name: 'James T.', role: 'Founder', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=96&h=96&q=80', quote: 'After the update, checkout feels smoother and faster.', stars: 5, tone: 'border-emerald-400/20 bg-emerald-400/[0.06]' },
                  { name: 'Aisha N.', role: 'Customer Success', avatar: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=96&h=96&q=80', quote: 'Delivery updates are late and support replies take too long.', stars: 2, tone: 'border-red-400/20 bg-red-400/[0.06]' },
                  { name: 'Liam W.', role: 'Engineering Manager', avatar: 'https://images.unsplash.com/photo-1527980965255-d3b416303d12?auto=format&fit=crop&w=96&h=96&q=80', quote: 'The weekly report makes issues easy to spot.', stars: 5, tone: 'border-emerald-400/20 bg-emerald-400/[0.06]' },
                ],
                [
                  { name: 'Olivia P.', role: 'E-commerce Manager', avatar: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=96&h=96&q=80', quote: 'Payment failed twice before it went through.', stars: 1, tone: 'border-red-400/20 bg-red-400/[0.06]' },
                  { name: 'Noah B.', role: 'Product Designer', avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=96&h=96&q=80', quote: 'The interface is clean and easy to understand.', stars: 5, tone: 'border-emerald-400/20 bg-emerald-400/[0.06]' },
                  { name: 'Mia C.', role: 'QA Analyst', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=96&h=96&q=80', quote: 'It would help to export reports as CSV.', stars: 4, tone: 'border-blue-400/20 bg-blue-400/[0.06]' },
                  { name: 'Ethan J.', role: 'Support Agent', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=96&h=96&q=80', quote: 'Support was helpful, but response time was slow.', stars: 3, tone: 'border-blue-400/20 bg-blue-400/[0.06]' },
                ],
                [
                  { name: 'Sophia H.', role: 'App User', avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=96&h=96&q=80', quote: 'We keep seeing the same login issue every week.', stars: 2, tone: 'border-red-400/20 bg-red-400/[0.06]' },
                  { name: 'Lucas D.', role: 'Growth Lead', avatar: 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=96&h=96&q=80', quote: 'The new search results are much more relevant.', stars: 5, tone: 'border-emerald-400/20 bg-emerald-400/[0.06]' },
                  { name: 'Hannah G.', role: 'Marketing Manager', avatar: 'https://images.unsplash.com/photo-1521119989659-a83eee488004?auto=format&fit=crop&w=96&h=96&q=80', quote: 'Notifications are useful but a bit too frequent.', stars: 3, tone: 'border-blue-400/20 bg-blue-400/[0.06]' },
                  { name: 'Ryan F.', role: 'Retail Customer', avatar: 'https://images.unsplash.com/photo-1463453091185-61582044d556?auto=format&fit=crop&w=96&h=96&q=80', quote: 'Checkout is finally working smoothly for us.', stars: 5, tone: 'border-emerald-400/20 bg-emerald-400/[0.06]' },
                ],
              ].map((col, colIndex) => {
                const items = [...col, ...col]
                const up = colIndex % 2 === 0
                return (
                  <div key={colIndex} className={`relative h-[520px] overflow-hidden sm:h-[760px] ${colIndex > 1 ? 'hidden sm:block' : ''} ${colIndex > 2 ? 'lg:block' : ''}`}>
                    <motion.div
                      className="flex flex-col gap-4"
                      animate={{ y: up ? ['0%', '-50%'] : ['-50%', '0%'] }}
                      transition={{ duration: 26 + colIndex * 4, repeat: Infinity, ease: 'linear' }}
                    >
                      {items.map((card, i) => (
                        <div key={`${colIndex}-${i}`} className={`rounded-[20px] border p-5 shadow-[0_18px_50px_rgba(0,0,0,0.28)] backdrop-blur-sm ${card.tone}`}>
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <img src={card.avatar} alt={card.name} loading="lazy" referrerPolicy="no-referrer" className="h-10 w-10 rounded-full object-cover ring-2 ring-white/10 bg-white/10" />
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-medium text-white/92">{card.name}</p>
                                <p className="truncate text-[11px] text-white/45">{card.role}</p>
                              </div>
                            </div>
                            <div className="shrink-0 rounded-full border border-white/[0.08] bg-black/20 px-2 py-1">
                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <IconStar key={n} size={11} className={n <= card.stars ? 'fill-amber-400 text-amber-400' : 'fill-transparent text-white/15'} />
                                ))}
                              </div>
                            </div>
                          </div>
                          <p className="mt-4 text-[13px] leading-7 text-white/78">?{card.quote}?</p>
                          <div className="mt-4 flex items-center justify-between">
                            <span className="text-[10px] uppercase tracking-[0.14em] text-white/35">Verified feedback</span>
                            <span className="text-[11px] font-medium text-white/45">{card.stars}.0</span>
                          </div>
                        </div>
                      ))}
                    </motion.div>
                  </div>
                )
              })}
            </div>
            <div className="absolute inset-0 bg-black/60" />
            <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black via-black/90 to-transparent" />
            <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/80 to-transparent" />
          </div>
          <div className="relative z-10 mx-auto max-w-[1600px] px-4 pb-10 pt-4 sm:px-8 sm:pb-14 sm:pt-6 lg:pt-8">
            <div className="relative mx-auto max-w-[1520px]">
              <div className="pointer-events-none absolute left-1/2 top-[14%] h-[600px] w-[min(1150px,98vw)] -translate-x-1/2 rounded-full bg-black/95 blur-3xl" />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-full bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.96)_0%,rgba(0,0,0,0.78)_38%,rgba(0,0,0,0.0)_74%)]" />
              <div className="relative mx-auto flex max-w-[920px] flex-col items-center text-center">
                  <motion.div initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="inline-flex items-center gap-4 rounded-full border border-white/[0.10] bg-white/[0.03] px-4 py-2">
                    <div className="flex items-center -space-x-2">
                      {[
                        'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=80&h=80&q=80',
                        'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=80&h=80&q=80',
                        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=80&h=80&q=80',
                        'https://images.unsplash.com/photo-1527980965255-d3b416303d12?auto=format&fit=crop&w=80&h=80&q=80',
                      ].map((src) => (
                        <img key={src} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-8 w-8 rounded-full border-2 border-black object-cover bg-white/10" />
                      ))}
                    </div>
                    <p className="text-[13px] text-[#B3B3B3]">Built for teams who listen to customers</p>
                  </motion.div>

                  <motion.h1 initial={{ opacity: 0, y: 32, scale: 0.96 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.08, ease: [0.22, 1, 0.36, 1] }} className="mt-8 max-w-[980px] text-[clamp(2.8rem,6.8vw,5.8rem)] font-semibold leading-[0.94] tracking-[-0.055em]">
                    <span className="hero-shine-text">Turn customer feedback</span>
                    <span className="block text-[#8A8A8A]">into product clarity.</span>
                  </motion.h1>

                  <motion.p initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 }} className="mt-7 max-w-[760px] text-[17px] leading-8 text-[#B3B3B3] sm:text-[20px] sm:leading-9">
                    FeedbackIQ brings scattered feedback into one workspace, helps you understand what customers are saying, and turns noise into clear product decisions.
                  </motion.p>

                  <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }} className="mt-8 flex w-full flex-col items-stretch gap-3 sm:mt-10 sm:w-auto sm:flex-row sm:items-center">
                    <Link to="/register" className="inline-flex items-center justify-center gap-2 rounded-full bg-[#FFFFFF] px-7 py-3.5 text-[15px] font-medium text-black transition-colors duration-200 hover:bg-[#EAEAEA]">
                      Start analyzing
                      <IconArrowRight size={16} />
                    </Link>
                    <a href="#platform" className="inline-flex items-center justify-center gap-2 rounded-full border border-white/[0.14] bg-transparent px-7 py-3.5 text-[15px] font-medium text-white transition-colors duration-200 hover:bg-white/[0.05]">
                      Explore platform
                    </a>
                  </motion.div>
                </div>


              <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:mt-8 xl:grid-cols-4 xl:items-end">
                <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 }} className="rounded-2xl border border-white/[0.10] bg-[#0D0D0D]/95 p-3 shadow-[0_20px_60px_rgba(0,0,0,0.45)] backdrop-blur-sm sm:p-4">
                  <ChartContainer config={radarConfig} className="h-[180px] w-full min-h-0 aspect-auto sm:h-[220px] xl:h-[260px]">
                    <RadarChart data={radarData} outerRadius="68%">
                      <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
                      <PolarGrid stroke="#2A2A2A" />
                      <PolarAngleAxis dataKey="metric" tick={{ fill: '#8A8A8A', fontSize: 10 }} />
                      <RechartsRadar dataKey="score" fill="var(--color-score)" fillOpacity={0.26} stroke="var(--color-score)" strokeWidth={2.2} />
                      <RechartsRadar dataKey="benchmark" fill="#A1A1AA" fillOpacity={0.08} stroke="#71717A" strokeWidth={1.5} />
                    </RadarChart>
                  </ChartContainer>
                </motion.div>

                <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.16 }} className="rounded-2xl border border-white/[0.10] bg-[#0D0D0D]/95 p-3 shadow-[0_20px_60px_rgba(0,0,0,0.45)] backdrop-blur-sm sm:p-4">
                  <ChartContainer config={overviewConfig} className="h-[180px] w-full min-h-0 aspect-auto sm:h-[220px] xl:h-[260px]">
                    <AreaChart data={overviewData} margin={{ left: -8, right: 0, top: 8, bottom: 0 }}>
                      <defs>
                        <linearGradient id="fillOverview" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--color-value)" stopOpacity={0.42} />
                          <stop offset="95%" stopColor="var(--color-value)" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="fillOverview2" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--color-previous)" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="var(--color-previous)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="#1f1f1f" />
                      <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={6} tick={{ fill: '#777', fontSize: 9 }} />
                      <ChartTooltip cursor={{ stroke: '#333' }} content={<ChartTooltipContent indicator="line" />} />
                      <Area dataKey="previous" type="natural" fill="url(#fillOverview2)" stroke="var(--color-previous)" strokeWidth={1.8} />
                      <Area dataKey="value" type="natural" fill="url(#fillOverview)" stroke="var(--color-value)" strokeWidth={2.4} activeDot={{ r: 4, fill: '#fff' }} />
                    </AreaChart>
                  </ChartContainer>
                </motion.div>

                <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.22 }} className="rounded-2xl border border-white/[0.10] bg-[#0D0D0D]/95 p-3 shadow-[0_20px_60px_rgba(0,0,0,0.45)] backdrop-blur-sm sm:p-4">
                  <ChartContainer config={categoryConfig} className="h-[180px] w-full min-h-0 aspect-auto sm:h-[220px] xl:h-[260px]">
                    <BarChart data={categoryData} margin={{ left: -18, right: 0, top: 8, bottom: 0 }} barGap={4}>
                      <CartesianGrid vertical={false} stroke="#1f1f1f" />
                      <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={6} tick={{ fill: '#777', fontSize: 9 }} />
                      <ChartTooltip cursor={{ fill: 'rgba(255,255,255,0.03)' }} content={<ChartTooltipContent />} />
                      <Bar dataKey="previous" fill="var(--color-previous)" radius={[8, 8, 0, 0]} />
                      <Bar dataKey="value" fill="var(--color-value)" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ChartContainer>
                </motion.div>

                <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.28 }} className="rounded-2xl border border-white/[0.10] bg-[#0D0D0D]/95 p-3 shadow-[0_20px_60px_rgba(0,0,0,0.45)] backdrop-blur-sm sm:p-4">
                  <ChartContainer config={pieConfig} className="h-[180px] w-full min-h-0 aspect-auto sm:h-[220px] xl:h-[260px]">
                    <PieChart>
                      <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                      <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={40} outerRadius={72} strokeWidth={3} stroke="#0D0D0D" paddingAngle={3} />
                    </PieChart>
                  </ChartContainer>
                </motion.div>
              </div>

            </div>
          </div>
          <SectionFade />
        </section>
        <PlatformShowcase />
        <ProblemSection />
        <UniversalDataImport />
        <AIFeedbackIntelligence />
        <SentimentAnalytics />
        <ProductInsights />
        <MachineLearning />
        <HowItWorks />
        <FaqSection />
        <FinalCtaFooter />
      </main>    </div>
  )
}
