import { useEffect, useState } from 'react'
import {
  Activity,
  BadgeCheck,
  BookOpen,
  BrainCircuit,
  Cpu,
  MessageSquare,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  UserCog,
  Users,
  XCircle,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { api, errorMessage } from '../lib/api'
import { formatDate, formatNumber, titleCase } from '../lib/format'
import { useAsync, useDebounced } from '../lib/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Alert } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Loader2, AlertTriangle } from 'lucide-react'

const badgeTone = { green:'border-emerald-500/20 bg-emerald-500/10 text-emerald-300', red:'border-rose-500/20 bg-rose-500/10 text-rose-300', amber:'border-amber-500/20 bg-amber-500/10 text-amber-300', blue:'border-sky-500/20 bg-sky-500/10 text-sky-300', violet:'border-violet-500/20 bg-violet-500/10 text-violet-300', slate:'border-white/10 bg-white/[0.05] text-[#B3B3B3]' }
function StatusBadge({ tone='slate', className='', children }) { return <Badge variant="outline" className={(badgeTone[tone]||badgeTone.slate) + ' ' + (className||'')}>{children}</Badge> }
function Field({ label, hint, children, required=false }) { return <label className="block space-y-1.5"><span className="block text-xs font-medium text-muted-foreground">{label}{required && <span className="ml-1 text-rose-400">*</span>}</span>{children}{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</label> }
function PageHeader({ eyebrow, title, description, actions }) { return (<div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0">{eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>{description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</div>) }
function SectionTitle({ title, description }) { return (<div><h2 className="text-sm font-semibold text-foreground">{title}</h2>{description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}</div>) }
function MetricStrip({ items = [], columns = 4, className = '' }) { const grids = {2:'grid-cols-1 sm:grid-cols-2',3:'grid-cols-1 sm:grid-cols-3',4:'grid-cols-2 xl:grid-cols-4'}; return (<Card className={className}><div className={`grid gap-px bg-border ${grids[columns]||grids[4]}`}>{items.map((item)=>{ const Icon=item.icon; return <div key={item.label} className="min-w-0 bg-card px-4 py-3"><div className="flex items-center justify-between gap-2"><p className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{item.label}</p>{Icon && <span className="rounded-md bg-muted p-1.5 text-muted-foreground"><Icon size={13} /></span>}</div><p className="mt-1.5 text-[22px] font-semibold leading-none tracking-tight text-foreground">{item.value}</p>{item.hint && <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.hint}</p>}</div> })}</div></Card>) }
function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><AlertTriangle size={22} className="text-rose-400" /><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }
function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
      <div className="rounded-2xl bg-muted p-3 text-muted-foreground">{Icon ? <Icon size={22} /> : null}</div>
      <div>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {description && <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted-foreground">{description}</p>}
      </div>
      {action ? <div>{action}</div> : null}
    </div>
  )
}
function Modal({ open, onClose, title, description, children, footer }) { return (<Dialog open={open} onOpenChange={(v)=>{ if(!v) onClose(); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader><div>{children}</div>{footer && <DialogFooter>{footer}</DialogFooter>}</DialogContent></Dialog>) }
function Pagination({ page, totalPages, onChange, totalElements }) { if (!totalPages) return null; return (<div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground"><span>Page {page + 1} of {totalPages}{totalElements !== undefined ? ' | ' + totalElements + ' records' : ''}</span><div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={page === 0} onClick={() => onChange(page - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => onChange(page + 1)}>Next</Button></div></div>) }
function Tabs({ tabs, active, onChange }) { return <div className="inline-flex rounded-lg border border-white/15 bg-white/[0.06] p-0.5">{tabs.map((tab) => { const value = typeof tab === 'string' ? tab : tab.value; const label = typeof tab === 'string' ? tab : tab.label; return <button key={value} type="button" onClick={() => onChange(value)} className={(active === value ? 'bg-white text-black shadow-sm ' : 'bg-transparent text-[#D4D4D4] hover:bg-white/10 hover:text-white ') + 'rounded-md px-3 py-1.5 text-xs font-medium transition-colors'}>{label}</button> })}</div> }

const roleOptions = [
  ['ADMIN', 'Administrator', 'Full access including user administration and audit logs.'],
  ['PRODUCT_MANAGER', 'Product manager', 'Workspace access to products, feedback, analytics and reports.'],
]

const tabs = [
  { value: 'users', label: 'Users' },
  { value: 'audit', label: 'Audit log' },
]

export default function AdminPanelPage() {
  const { user: currentUser } = useAuth()
  const toast = useToast()
  const [tab, setTab] = useState('users')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [auditPage, setAuditPage] = useState(0)
  const debouncedQuery = useDebounced(query)
  const [target, setTarget] = useState(null)
  const [form, setForm] = useState({ roles: [], enabled: true })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const { data: stats, loading: statsLoading, error: statsError, reload: reloadStats } = useAsync(async () => {
    const response = await api.get('/admin/stats')
    return response.data
  }, [])

  const { data: users, loading: usersLoading, error: usersError, reload: reloadUsers } = useAsync(async () => {
    const response = await api.get('/admin/users', { params: { q: debouncedQuery || undefined, page, size: 15 } })
    return response.data
  }, [debouncedQuery, page])

  const { data: logs, loading: logsLoading, error: logsError, reload: reloadLogs } = useAsync(async () => {
    const response = await api.get('/admin/audit-logs', { params: { page: auditPage, size: 30 } })
    return response.data
  }, [auditPage])

  useEffect(() => {
    setPage(0)
  }, [debouncedQuery])

  const openEdit = (targetUser) => {
    setTarget(targetUser)
    setForm({ roles: [...(targetUser.roles || [])], enabled: targetUser.enabled })
    setFormError('')
  }

  const toggleRole = (role) => {
    setForm((current) => ({
      ...current,
      roles: current.roles.includes(role)
        ? current.roles.filter((value) => value !== role)
        : [...current.roles, role],
    }))
  }

  const save = async (event) => {
    event.preventDefault()
    if (!target) return
    setSaving(true)
    setFormError('')
    try {
      const { data: updated } = await api.put(`/admin/users/${target.id}`, form)
      toast.success(`Updated ${updated.fullName}.`)
      setTarget(null)
      reloadUsers()
      reloadStats()
      reloadLogs()
    } catch (err) {
      setFormError(errorMessage(err, 'Unable to update this user.'))
    } finally {
      setSaving(false)
    }
  }

  const refreshAll = () => {
    reloadStats()
    reloadUsers()
    if (tab === 'audit') reloadLogs()
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Administration"
        title="Admin panel"
        description="Platform-wide statistics, user role management and the immutable audit trail. Administrative actions are recorded automatically."
        actions={
          <Button variant="secondary" size="sm" onClick={refreshAll}>
            <RefreshCw size={14} /> Refresh
          </Button>
        }
      />

      {statsError ? (
        <ErrorState error={statsError} onRetry={reloadStats} title="Could not load admin statistics" />
      ) : statsLoading && !stats ? (
        <Loading label="Loading platform statistics…" />
      ) : (
        <MetricStrip
          items={[
            { label: 'Users', value: formatNumber(stats.totalUsers), hint: `${formatNumber(stats.activeUsers)} enabled`, icon: Users, tone: 'brand' },
            { label: 'Products', value: formatNumber(stats.totalProducts), hint: 'Workspaces on this instance', icon: Server, tone: 'violet' },
            { label: 'Feedback', value: formatNumber(stats.totalFeedback), hint: `${formatNumber(stats.totalAnalyses)} analysis runs`, icon: MessageSquare, tone: 'amber' },
            { label: 'Notifications', value: formatNumber(stats.totalNotifications), hint: 'System and user notifications', icon: Activity, tone: 'green' },
          ]}
          columns={4}
        />
      )}

      {stats && (
        <MetricStrip
          items={[
            { label: 'Cloud LLM analyses', value: formatNumber(stats.geminiAnalyses), hint: 'Gemini + Vertex AI runs stored', icon: BrainCircuit, tone: 'brand' },
            { label: 'Local analyses', value: formatNumber(stats.localAnalyses), hint: 'ML + rule baseline runs', icon: Cpu, tone: 'slate' },
            { label: 'Failed analyses', value: formatNumber(stats.failedAnalyses), hint: 'Recorded failures, never hidden', icon: XCircle, tone: 'red' },
            { label: 'Analyses stored', value: formatNumber(stats.totalAnalyses), hint: 'Every provider run persisted', icon: BadgeCheck, tone: 'green' },
          ]}
          columns={4}
        />
      )}

      <Card className="p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs tabs={tabs} active={tab} onChange={setTab} />
          {tab === 'users' && (
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input className="w-56 pl-8" placeholder="Search name or email" value={query} onChange={(event) => setQuery(event.target.value)} />
            </div>
          )}
        </div>
      </Card>

      {tab === 'users' ? (
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <SectionTitle title="User accounts" description="Roles and access are enforced by the backend on every request." />
            <StatusBadge tone="slate">{formatNumber(users?.totalElements || 0)} users</StatusBadge>
          </div>
          {usersLoading && !users ? (
            <Loading label="Loading users…" />
          ) : usersError ? (
            <ErrorState error={usersError} onRetry={reloadUsers} />
          ) : !users.content.length ? (
            <EmptyState icon={Users} title="No users match this search" description="Clear the search to see every account." />
          ) : (
            <>
              <div className="divide-y divide-slate-100">
                {users.content.map((item) => (
                  <div key={item.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                        {item.fullName.slice(0, 2).toUpperCase() || ''}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-200">{item.fullName}</p>
                          {item.id === currentUser.id && <StatusBadge tone="blue">You</StatusBadge>}
                          <StatusBadge tone={item.enabled ? 'green' : 'slate'}>{item.enabled ? 'Enabled' : 'Disabled'}</StatusBadge>
                        </div>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{item.email}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {item.roles.map((role) => (
                            <StatusBadge key={role} tone={role === 'ADMIN' ? 'violet' : 'slate'}>{titleCase(role)}</StatusBadge>
                          ))}
                          <span className="text-[10px] text-slate-400">
                            {formatNumber(item.productCount)} products · joined {formatDate(item.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-[10px] text-slate-400">
                        {item.lastLoginAt ? `last login ${formatDate(item.lastLoginAt, true)}` : 'never signed in'}
                      </span>
                      <Button variant="secondary" size="sm" onClick={() => openEdit(item)}>
                        <UserCog size={14} /> Manage
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <Pagination page={users.page} totalPages={users.totalPages} totalElements={users.totalElements} onChange={setPage} />
            </>
          )}
        </Card>
      ) : (
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <SectionTitle title="Audit trail" description="Security-relevant actions recorded by the backend" />
            <StatusBadge tone="slate">{formatNumber(logs?.totalElements || 0)} entries</StatusBadge>
          </div>
          {logsLoading && !logs ? (
            <Loading label="Loading audit log…" />
          ) : logsError ? (
            <ErrorState error={logsError} onRetry={reloadLogs} />
          ) : !logs.content.length ? (
            <EmptyState icon={BookOpen} title="No audit entries yet" description="Actions such as sign-in, product changes and imports will appear here." />
          ) : (
            <>
              <div className="divide-y divide-slate-100">
                {logs.content.map((log) => (
                  <div key={log.id} className="px-5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone="blue">{titleCase(log.action)}</StatusBadge>
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{log.user || 'System'}</span>
                        {log.entityType && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {titleCase(log.entityType)}{log.entityId ? ` #${log.entityId}` : ''}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400">{formatDate(log.createdAt, true)}</span>
                    </div>
                    {log.details && <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{log.details}</p>}
                    <p className="mt-0.5 font-mono text-[10px] text-slate-400">IP {log.ipAddress || 'unknown'}</p>
                  </div>
                ))}
              </div>
              <Pagination page={logs.page} totalPages={logs.totalPages} totalElements={logs.totalElements} onChange={setAuditPage} />
            </>
          )}
        </Card>
      )}

      <Alert tone="blue" title="Role model">
        <span className="inline-flex items-center gap-1"><ShieldCheck size={12} /> ADMIN</span> can manage users and view
        this panel. <span className="inline-flex items-center gap-1"><Users size={12} /> PRODUCT_MANAGER</span> has
        workspace access without user administration. You cannot disable your own account or remove your own ADMIN role.
      </Alert>

      {target && (
        <Modal
          open
          onClose={() => setTarget(null)}
          title={`Manage ${target.fullName}`}
          description={target.email}
          footer={
            <>
              <Button variant="secondary" onClick={() => setTarget(null)}>Cancel</Button>
              <Button type="submit" form="admin-user-form" loading={saving}>Save changes</Button>
            </>
          }
        >
          <form id="admin-user-form" onSubmit={save} className="space-y-4">
            {formError && <Alert tone="red">{formError}</Alert>}
            <Field label="Roles" hint="At least one role is required.">
              <div className="space-y-2">
                {roleOptions.map(([value, label, description]) => {
                  const checked = form.roles.includes(value)
                  const selfLocked = target.id === currentUser.id && value === 'ADMIN' && checked
                  return (
                    <label
                      key={value}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition ${
                        checked ? 'border-brand-300 bg-brand-50/60' : 'border-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 dark:bg-slate-950/40'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600"
                        checked={checked}
                        disabled={selfLocked}
                        onChange={() => toggleRole(value)}
                      />
                      <span>
                        <span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">{label}</span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">{description}</span>
                        {selfLocked && <span className="block text-[10px] text-amber-600">You cannot remove your own ADMIN role.</span>}
                      </span>
                    </label>
                  )
                })}
              </div>
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
                checked={form.enabled}
                disabled={target.id === currentUser.id}
                onChange={(event) => setForm({ ...form, enabled: event.target.checked })}
              />
              Account enabled
              {target.id === currentUser.id && <span className="text-[10px] text-amber-600">(you cannot disable yourself)</span>}
            </label>
          </form>
        </Modal>
      )}
    </div>
  )
}