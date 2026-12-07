import { useEffect, useState } from 'react'
import { BadgeCheck, BrainCircuit, CheckCircle2, CloudUpload, Database, HardDrive, KeyRound, Lock, Radio, RefreshCw, Server, ShieldCheck, UserRound, XCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useProducts } from '../context/ProductContext'
import { useToast } from '../context/ToastContext'
import { api, errorMessage, tokenStore } from '../lib/api'
import { formatDate, formatNumber, titleCase } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Alert } from '@/components/ui/alert'
import { Loader2, AlertTriangle } from 'lucide-react'

const badgeTone = { green:'border-emerald-500/20 bg-emerald-500/10 text-emerald-300', red:'border-rose-500/20 bg-rose-500/10 text-rose-300', amber:'border-amber-500/20 bg-amber-500/10 text-amber-300', blue:'border-sky-500/20 bg-sky-500/10 text-sky-300', violet:'border-violet-500/20 bg-violet-500/10 text-violet-300', slate:'border-white/10 bg-white/[0.05] text-[#B3B3B3]' }
function StatusBadge({ tone='slate', className='', children }) { return <Badge variant="outline" className={(badgeTone[tone]||badgeTone.slate) + ' ' + (className||'')}>{children}</Badge> }
function Field({ label, hint, children, required=false }) { return <label className="block space-y-1.5"><span className="block text-xs font-medium text-muted-foreground">{label}{required && <span className="ml-1 text-rose-400">*</span>}</span>{children}{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</label> }
function PageHeader({ eyebrow, title, description, actions, meta }) { return (<div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0">{eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>{description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}{meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</div>) }
function SectionTitle({ title, description, actions }) { return (<div className="flex items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-foreground">{title}</h2>{description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}</div>{actions}</div>) }
function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><AlertTriangle size={22} className="text-rose-400" /><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }
function Tabs({ tabs, active, onChange }) { return <div className="inline-flex rounded-lg border border-white/15 bg-white/[0.06] p-0.5">{tabs.map((tab) => { const value = typeof tab === 'string' ? tab : tab.value; const label = typeof tab === 'string' ? tab : tab.label; return <button key={value} type="button" onClick={() => onChange(value)} className={(active === value ? 'bg-white text-black shadow-sm ' : 'bg-transparent text-[#D4D4D4] hover:bg-white/10 hover:text-white ') + 'rounded-md px-3 py-1.5 text-xs font-medium transition-colors'}>{label}</button> })}</div> }

const baseTabs = [
  { value: 'profile', label: 'Profile' },
  { value: 'security', label: 'Security' },
  { value: 'system', label: 'System status', adminOnly: true },
  { value: 'integrations', label: 'Integrations', adminOnly: true },
]

function StatusRow({ label, value, tone = 'slate', hint }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 py-2">
      <div>
        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">{label}</p>
        {hint && <p className="text-[10px] text-slate-400">{hint}</p>}
      </div>
      {tone ? <StatusBadge tone={tone}>{value}</StatusBadge> : <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{value}</p>}
    </div>
  )
}

export default function SettingsPage() {
  const { user, updateUser, isAdmin } = useAuth()
  const { activeProduct } = useProducts()
  const toast = useToast()
  const tabs = baseTabs.filter((item) => !item.adminOnly || isAdmin)
  const [tab, setTab] = useState('profile')

  const [profile, setProfile] = useState({ fullName: user.fullName || '', email: user.email || '' })
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileErrors, setProfileErrors] = useState({})

  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [passwordErrors, setPasswordErrors] = useState({})

  const [syncing, setSyncing] = useState(false)
  const [syncResult, setSyncResult] = useState(null)

  useEffect(() => {
    setProfile({ fullName: user.fullName || '', email: user.email || '' })
  }, [user])

  const { data: system, loading: systemLoading, error: systemError, reload: reloadSystem } = useAsync(async () => {
    const [status, providers, bigquery, pubsub] = await Promise.all([
      api.get('/system/status'),
      api.get('/system/ai-providers'),
      api.get('/system/bigquery'),
      api.get('/system/pubsub'),
    ])
    return {
      status: status.data,
      providers: providers.data,
      bigquery: bigquery.data,
      pubsub: pubsub.data,
    }
  }, [isAdmin && (tab === 'system' || tab === 'integrations')])

  const saveProfile = async (event) => {
    event.preventDefault()
    setProfileSaving(true)
    setProfileError('')
    setProfileErrors({})
    try {
      const { data } = await api.put('/auth/profile', profile)
      tokenStore.set(data?.token)
      updateUser(data?.user)
      toast.success('Profile updated.')
    } catch (err) {
      setProfileError(errorMessage(err, 'Unable to update your profile.'))
      setProfileErrors(profileErrors(err))
    } finally {
      setProfileSaving(false)
    }
  }

  const savePassword = async (event) => {
    event.preventDefault()
    setPasswordError('')
    setPasswordErrors({})
    if (password.newPassword !== password.confirm) {
      setPasswordError('The new password and confirmation do not match.')
      return
    }
    setPasswordSaving(true)
    try {
      await api.put('/auth/password', {
        currentPassword: password.currentPassword,
        newPassword: password.newPassword,
      })
      toast.success('Password updated.')
      setPassword({ currentPassword: '', newPassword: '', confirm: '' })
    } catch (err) {
      setPasswordError(errorMessage(err, 'Unable to change your password.'))
      setPasswordErrors(profileErrors(err))
    } finally {
      setPasswordSaving(false)
    }
  }

  const syncBigQuery = async () => {
    if (!activeProduct) {
      toast.error('Select a product before syncing to BigQuery.')
      return
    }
    setSyncing(true)
    setSyncResult(null)
    try {
      const { data } = await api.post('/system/bigquery/sync', null, { params: { productId: activeProduct.id } })
      setSyncResult(data)
      if (data?.uploadedToBigQuery) {
        toast.success(`Exported ${formatNumber(data?.feedbackRows)} feedback rows to BigQuery.`)
      } else {
        toast.info('BigQuery is not configured; a local NDJSON export was written instead.')
      }
      reloadSystem()
    } catch (err) {
      toast.error(errorMessage(err, 'The BigQuery export failed.'))
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Settings"
        title="Account & platform"
        description="Manage your profile, password and inspect the live configuration of AI providers, database and cloud integrations."
        actions={
          <Button variant="secondary" size="sm" onClick={reloadSystem}>
            <RefreshCw size={14} /> Refresh status
          </Button>
        }
      />

      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      {tab === 'profile' && (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="p-4 xl:col-span-2">
            <SectionTitle title="Your profile" description="The name and email attached to your analysis and audit history." />
            <form onSubmit={saveProfile} className="mt-4 space-y-4">
              {profileError && <Alert tone="red">{profileError}</Alert>}
              <Field label="Full name" error={profileErrors.fullName}>
                <Input
                  required
                  maxLength={120}
                  value={profile.fullName}
                  onChange={(event) => setProfile({ ...profile, fullName: event.target.value })}
                />
              </Field>
              <Field label="Email address" error={profileErrors.email}>
                <Input
                  required
                  type="email"
                  value={profile.email}
                  onChange={(event) => setProfile({ ...profile, email: event.target.value })}
                />
              </Field>
              <div className="flex justify-end">
                <Button type="submit" loading={profileSaving}>
                  <UserRound size={15} /> Save profile
                </Button>
              </div>
            </form>
          </Card>

          <Card className="p-4">
            <SectionTitle title="Account" />
            <dl className="mt-3 space-y-2 text-sm">
              {[
                ['Account ID', `#${user?.id ?? '-'}`],
                ['Roles', (user?.roles || []).map(titleCase).join(', ') || '-'],
                ['Status', user.enabled ? 'Enabled' : 'Disabled'],
                ['Created', formatDate(user.createdAt, true)],
                ['Last login', user?.lastLoginAt ? formatDate(user.lastLoginAt, true) : '-'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="max-w-[60%] break-words text-right text-xs font-semibold text-slate-800 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 rounded-md bg-slate-50 dark:bg-slate-950/40 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Your role determines access to the Admin Panel. Role changes are performed by an administrator from the
              Admin Panel and recorded in the audit log.
            </div>
          </Card>
        </div>
      )}

      {tab === 'security' && (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="p-4 xl:col-span-2">
            <SectionTitle title="Change password" description="Passwords are hashed with BCrypt. The new password requires at least 8 characters with a letter and a number." />
            <form onSubmit={savePassword} className="mt-4 space-y-4">
              {passwordError && <Alert tone="red">{passwordError}</Alert>}
              <Field label="Current password" error={passwordErrors.currentPassword}>
                <Input
                  required
                  type="password"
                  autoComplete="current-password"
                  value={password.currentPassword}
                  onChange={(event) => setPassword({ ...password, currentPassword: event.target.value })}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="New password" error={passwordErrors.newPassword} hint="Minimum 8 characters, one letter, one number.">
                  <Input
                    required
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    value={password.newPassword}
                    onChange={(event) => setPassword({ ...password, newPassword: event.target.value })}
                  />
                </Field>
                <Field label="Confirm new password">
                  <Input
                    required
                    type="password"
                    autoComplete="new-password"
                    value={password.confirm}
                    onChange={(event) => setPassword({ ...password, confirm: event.target.value })}
                  />
                </Field>
              </div>
              <div className="flex justify-end">
                <Button type="submit" loading={passwordSaving}>
                  <KeyRound size={15} /> Update password
                </Button>
              </div>
            </form>
          </Card>

          <Card className="p-4">
            <SectionTitle title="Session & security" />
            <div className="mt-3 space-y-3 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
              <div className="flex gap-2">
                <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-500" />
                Requests are authenticated with a signed JWT bearer token.
              </div>
              <div className="flex gap-2">
                <Lock size={14} className="mt-0.5 shrink-0 text-emerald-500" />
                API authorisation is enforced server-side; hiding UI elements is not treated as security.
              </div>
              <div className="flex gap-2">
                <KeyRound size={14} className="mt-0.5 shrink-0 text-emerald-500" />
                Changing your password does not invalidate other active tokens, so sign out on shared machines.
              </div>
            </div>
            <div className="mt-4 rounded-md bg-slate-50 dark:bg-slate-950/40 px-3 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
              JWT expiry is configured by <span className="font-mono text-[10px]">JWT_EXPIRATION_MS</span> in the backend
              environment.
            </div>
          </Card>
        </div>
      )}

      {tab === 'system' && (
        <div className="space-y-4">
          {systemLoading && !system ? (
            <Loading label="Reading live system statusâ€¦" />
          ) : systemError ? (
            <ErrorState error={systemError} onRetry={reloadSystem} />
          ) : system ? (
            <>
              <Alert tone="blue" title="Live values, not configuration claims">
                Everything below is read from the running Spring Boot application. A provider shown as unavailable is
                genuinely unconfigured or unreachable in this environment.
              </Alert>

              <div className="grid gap-4 xl:grid-cols-2">
                <Card className="p-4">
                  <SectionTitle title="Application" description={`Generated ${formatDate(system.status.generatedAt, true)}`} />
                  <div className="mt-2">
                    <StatusRow label="Application" value={`${system.status.application} v${system.status.version}`} tone="blue" />
                    <StatusRow label="Active profile" value={system.status.profile || 'default'} tone="violet" />
                    <StatusRow label="Database" value={system.status.database} tone="green" />
                    <StatusRow label="Total feedback" value={formatNumber(system.status.totalFeedback)} tone={null} />
                    <StatusRow label="Stored analysis runs" value={formatNumber(system.status.totalAnalyses)} tone={null} />
                    <StatusRow label="Pending / failed" value={formatNumber(system.status.pendingAnalyses)} tone={system.status.pendingAnalyses > 0 ? 'amber' : 'green'} />
                  </div>
                </Card>

                <Card className="p-4">
                  <SectionTitle title="AI providers" description="Resolved availability from the provider router" />
                  <div className="mt-3 space-y-2">
                    {system.providers.map((provider) => (
                      <div key={provider.id} className="flex flex-col gap-1 rounded-md border border-slate-200 dark:border-slate-800 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-2">
                          <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${provider.available ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                            {provider.available ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{provider.name}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">{provider.model || 'Model not configured'}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge tone={provider.available ? 'green' : provider.configured ? 'amber' : 'slate'}>
                            {provider.available ? 'Available' : provider.configured ? 'Configured, unreachable' : 'Not configured'}
                          </StatusBadge>
                          <span className="max-w-xs text-[11px] text-slate-500 dark:text-slate-400">{provider.detail}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>

              <Card className="p-4">
                <SectionTitle title="Local ML service" description="Python scikit-learn microservice health" />
                <div className="mt-2 grid gap-x-8 sm:grid-cols-2">
                  <StatusRow label="Enabled" value={system.status.localMlConfigured ? 'Yes' : 'No'} tone={system.status.localMlConfigured ? 'green' : 'slate'} />
                  <StatusRow label="Reachable" value={system.status.localMlReachable ? 'Yes' : 'No'} tone={system.status.localMlReachable ? 'green' : 'red'} />
                  <StatusRow label="Model" value={system.status.localMlModel || 'â€”'} tone={null} />
                  <StatusRow label="Purpose" value="Fallback provider when cloud LLMs are unavailable" tone={null} />
                </div>
                <p className="mt-3 rounded-md bg-slate-50 dark:bg-slate-950/40 px-4 py-3 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                  Start the service with <span className="font-mono text-[10px]">uvicorn app.main:app --port 8000</span>{' '}
                  from <span className="font-mono text-[10px]">ml-service/</span>. If it is offline, analysis falls back
                  to the deterministic rule baseline and the fallback is recorded per analysis run.
                </p>
              </Card>
            </>
          ) : null}
        </div>
      )}

      {tab === 'integrations' && (
        <div className="space-y-4">
          {systemLoading && !system ? (
            <Loading label="Reading integration statusâ€¦" />
          ) : systemError ? (
            <ErrorState error={systemError} onRetry={reloadSystem} />
          ) : system ? (
            <>
              <div className="grid gap-4 xl:grid-cols-2">
                <Card className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <SectionTitle title="BigQuery export" description="Analytics warehouse integration" />
                    <span className={`rounded-md p-2 ${system.bigquery.enabled ? 'bg-sky-50 text-sky-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                      <Database size={18} />
                    </span>
                  </div>
                  <div className="mt-2">
                    <StatusRow label="Enabled" value={system.bigquery.enabled ? 'Yes' : 'No'} tone={system.bigquery.enabled ? 'green' : 'slate'} />
                    <StatusRow label="Configured" value={system.bigquery.configured ? 'Yes' : 'No'} tone={system.bigquery.configured ? 'green' : 'amber'} />
                    <StatusRow label="Mode" value={titleCase(system.bigquery.mode)} tone="blue" />
                    <StatusRow label="Project" value={system.bigquery.projectId || 'â€”'} tone={null} />
                    <StatusRow label="Dataset" value={system.bigquery.dataset || 'â€”'} tone={null} />
                    <StatusRow label="Location" value={system.bigquery.location || 'â€”'} tone={null} />
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{system.bigquery.detail}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button size="sm" loading={syncing} onClick={syncBigQuery} disabled={!activeProduct}>
                      <CloudUpload size={14} /> Export {activeProduct ? activeProduct.name : 'select a product'}
                    </Button>
                    {!system.bigquery.configured && <StatusBadge tone="amber">Local NDJSON fallback</StatusBadge>}
                  </div>
                  {syncResult && (
                    <div className="mt-3 rounded-md border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                      <p className="font-semibold text-slate-700 dark:text-slate-300">
                        {syncResult.uploadedToBigQuery ? 'Uploaded to BigQuery' : 'Exported locally'} Â· {syncResult.mode}
                      </p>
                      <p className="mt-1">Destination: <span className="font-mono text-[10px]">{syncResult.destination}</span></p>
                      <p className="mt-1">
                        {formatNumber(syncResult.feedbackRows)} feedback rows Â· {formatNumber(syncResult.analysisRows)} analysis rows
                      </p>
                      <p className="mt-1 text-slate-500 dark:text-slate-400">{syncResult.detail}</p>
                    </div>
                  )}
                </Card>

                <Card className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <SectionTitle title="Pub/Sub events" description="Asynchronous ingestion event transport" />
                    <span className={`rounded-md p-2 ${system.pubsub.enabled ? 'bg-sky-50 text-sky-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                      <Radio size={18} />
                    </span>
                  </div>
                  <div className="mt-2">
                    <StatusRow label="Enabled" value={system.pubsub.enabled ? 'Yes' : 'No'} tone={system.pubsub.enabled ? 'green' : 'slate'} />
                    <StatusRow label="Mode" value={titleCase(system.pubsub.mode)} tone="blue" />
                    <StatusRow label="Project" value={system.pubsub.projectId || 'â€”'} tone={null} />
                    <StatusRow label="Topic" value={system.pubsub.topic || 'â€”'} tone={null} />
                    <StatusRow label="Subscription" value={system.pubsub.subscription || 'â€”'} tone={null} />
                    <StatusRow label="Google configured" value={system.pubsub.googleConfigured ? 'Yes' : 'No'} tone={system.pubsub.googleConfigured ? 'green' : 'amber'} />
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{system.pubsub.detail}</p>
                  <div className="mt-3 rounded-md bg-slate-50 dark:bg-slate-950/40 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    In local mode, ingestion events flow through the in-process Spring event bus. If a Google Pub/Sub
                    publish fails, the event falls back to the local bus so feedback is not dropped.
                  </div>
                </Card>
              </div>

              <Card className="p-4">
                <SectionTitle title="Enabling real cloud integrations" description="All credentials are environment variables; nothing is stored in source control." />
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  {[
                    { icon: BrainCircuit, title: 'Gemini', env: 'GEMINI_API_KEY Â· GEMINI_MODEL', body: 'Analysis provider for sentiment, categories, summaries and feature extraction.' },
                    { icon: Server, title: 'Vertex AI', env: 'VERTEX_PROJECT_ID Â· VERTEX_LOCATION', body: 'Alternate Google Cloud LLM provider using Application Default Credentials.' },
                    { icon: HardDrive, title: 'BigQuery / Pub/Sub', env: 'BIGQUERY_ENABLED Â· PUBSUB_ENABLED', body: 'Warehouse export and event transport for multi-service deployments.' },
                  ].map((item) => (
                    <div key={item.title} className="rounded-md border border-slate-200 dark:border-slate-800 p-3.5">
                      <item.icon size={17} className="text-brand-600" />
                      <p className="mt-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">{item.title}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{item.body}</p>
                      <p className="mt-1.5 font-mono text-[10px] text-slate-400">{item.env}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <BadgeCheck size={13} className="text-emerald-500" /> The application runs fully locally with H2 and the rule
                  baseline when no cloud credentials are present.
                </div>
              </Card>
            </>
          ) : null}
        </div>
      )}
    </div>
  )
}
