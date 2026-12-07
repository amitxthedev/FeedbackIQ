import { useState } from 'react'
import { motion } from 'motion/react'
import { IconArrowsExchange, IconArrowRight, IconCalendar, IconCircleCheck, IconFileSpreadsheet, IconFileText, IconMessage2, IconStar, IconUser } from '@tabler/icons-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SectionFade } from '@/components/ui/section-fade'

const formats = {
  csv: {
    label: 'CSV',
    icon: IconFileText,
    fileName: 'customer_feedback_export.csv',
    rows: [
      { source: 'review_text', field: 'Feedback text', icon: IconMessage2, status: 'Matched' },
      { source: 'rating', field: 'Rating', icon: IconStar, status: 'Matched' },
      { source: 'created_at', field: 'Feedback date', icon: IconCalendar, status: 'Matched' },
      { source: 'customer_email', field: 'Customer', icon: IconUser, status: 'Optional' },
    ],
  },
  xlsx: {
    label: 'XLSX',
    icon: IconFileSpreadsheet,
    fileName: 'app-reviews-q2.xlsx',
    rows: [
      { source: 'Comment', field: 'Feedback text', icon: IconMessage2, status: 'Matched' },
      { source: 'Stars', field: 'Rating', icon: IconStar, status: 'Matched' },
      { source: 'Submitted On', field: 'Feedback date', icon: IconCalendar, status: 'Matched' },
      { source: 'Plan', field: 'Category', icon: IconUser, status: 'Optional' },
    ],
  },
}

export function UniversalDataImport() {
  const [active, setActive] = useState('csv')
  const current = formats[active]
  const ActiveIcon = current.icon

  return (
    <section className="relative overflow-hidden bg-background">
      <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 sm:py-28">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:items-end">
          <motion.div initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
            <p className="text-[12px] tracking-[0.2em] text-muted-foreground">UNIVERSAL DATA IMPORT</p>
            <h2 className="mt-5 max-w-[820px] text-[clamp(2.2rem,5vw,4.5rem)] font-semibold leading-[0.96] tracking-[-0.05em] text-foreground">
              Your feedback,
              <span className="block text-muted-foreground">whatever the format.</span>
            </h2>
          </motion.div>
          <motion.p initial={{ opacity: 0, y: 28, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-80px' }} transition={{ duration: 0.7, delay: 0.06, ease: [0.22, 1, 0.36, 1] }} className="max-w-[460px] text-[16px] leading-8 text-muted-foreground lg:justify-self-end">
            Bring customer feedback together from different spreadsheets and file structures. Organize, map and prepare your data for meaningful analysis.
          </motion.p>
        </div>

        <div className="mt-12 grid gap-4 lg:grid-cols-12 lg:gap-5">
          <motion.div initial={{ opacity: 0, y: 32, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-70px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="lg:col-span-7">
            <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
              <CardHeader className="border-b border-white/[0.08] p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Source file</p>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.03]">
                        <ActiveIcon className="h-4 w-4 text-white/85" />
                      </div>
                      <div>
                        <CardTitle className="text-[18px] font-medium tracking-[-0.02em] text-foreground sm:text-[20px]">{current.fileName}</CardTitle>
                        <p className="mt-1 text-[12px] text-muted-foreground">Sample column names</p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {Object.entries(formats).map(([key, value]) => {
                      const Icon = value.icon
                      const selected = active === key
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setActive(key)}
                          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-[13px] transition-colors duration-200 ${selected ? 'border-white/[0.18] bg-white text-black' : 'border-white/[0.12] bg-transparent text-muted-foreground hover:bg-white/[0.04] hover:text-foreground'}`}
                          aria-pressed={selected}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {value.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table className="min-w-[560px]">
                    <TableHeader>
                      <TableRow className="border-white/[0.08] hover:bg-transparent">
                        <TableHead className="h-11 px-5 text-[11px] font-medium tracking-[0.14em] text-muted-foreground sm:px-6">Source column</TableHead>
                        <TableHead className="h-11 px-5 text-[11px] font-medium tracking-[0.14em] text-muted-foreground sm:px-6">Mapped to</TableHead>
                        <TableHead className="h-11 px-5 text-right text-[11px] font-medium tracking-[0.14em] text-muted-foreground sm:px-6">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {current.rows.map((row, index) => (
                        <motion.tr
                          key={`${active}-${row.source}`}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.22, delay: index * 0.03 }}
                          className="border-b border-white/[0.06] transition-colors hover:bg-white/[0.02]"
                        >
                          <TableCell className="px-5 py-4 sm:px-6">
                            <Badge variant="outline" className="rounded-md border-white/[0.10] bg-white/[0.02] px-2.5 py-1 font-mono text-[11px] font-normal text-[#D4D4D4]">
                              {row.source}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-5 py-4 sm:px-6">
                            <div className="flex items-center gap-3 text-[14px] text-foreground/90">
                              <IconArrowsExchange className="h-3.5 w-3.5 shrink-0 text-white/35" />
                              <span>{row.field}</span>
                            </div>
                          </TableCell>
                          <TableCell className="px-5 py-4 text-right sm:px-6">
                            <Badge
                              variant={row.status === 'Matched' ? 'secondary' : 'outline'}
                              className={row.status === 'Matched'
                                ? 'rounded-full border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-normal text-emerald-300 hover:bg-emerald-400/10'
                                : 'rounded-full border-blue-400/20 bg-blue-400/10 px-2.5 py-1 text-[10px] font-normal text-blue-300'}
                            >
                              {row.status === 'Matched' ? <IconCircleCheck className="mr-1 h-3 w-3" /> : null}
                              {row.status}
                            </Badge>
                          </TableCell>
                        </motion.tr>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 32, scale: 0.96 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: false, amount: 0.2, margin: '-70px' }} transition={{ duration: 0.55, delay: 0.08 }} className="lg:col-span-5">
            <Card className="h-full border-white/[0.08] bg-[#0B0B0B] shadow-none">
              <CardHeader className="border-b border-white/[0.08] p-5 sm:p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Ready for analysis</p>
                    <CardTitle className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-foreground">Standardized structure</CardTitle>
                  </div>
                  <Badge variant="outline" className="rounded-full border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-normal text-emerald-300">
                    <IconCircleCheck className="mr-1 h-3 w-3" />
                    Mapped
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-5 sm:p-6">
                <div className="space-y-3">
                  {current.rows.map((row, index) => {
                    const Icon = row.icon
                    return (
                      <motion.div
                        key={`${active}-out-${row.field}`}
                        initial={{ opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.22, delay: index * 0.03 }}
                        className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-black/20">
                            <Icon className="h-4 w-4 text-white/75" />
                          </div>
                          <div>
                            <p className="text-[14px] text-foreground">{row.field}</p>
                            <p className="text-[12px] text-muted-foreground">FeedbackIQ field</p>
                          </div>
                        </div>
                        <IconArrowRight className="h-4 w-4 text-white/25" />
                      </motion.div>
                    )
                  })}
                </div>

                <p className="mt-6 text-[12px] leading-6 text-muted-foreground">
                  Sample column names shown. Real imports use your file’s actual structure.
                </p>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </div>
      <SectionFade />
    </section>
  )
}
