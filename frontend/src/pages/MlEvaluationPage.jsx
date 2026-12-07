import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock, FlaskConical, History, Layers, PlayCircle, RefreshCw, RotateCcw, Server, Sparkles, XCircle, TrendingUp, ShieldAlert, Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useProducts } from '../context/ProductContext'
import { api } from '../lib/api'
import { formatDate, formatNumber, formatPercent, relativeTime, titleCase } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'

const badgeTone = { green:'border-emerald-500/20 bg-emerald-500/10 text-emerald-300', red:'border-rose-500/20 bg-rose-500/10 text-rose-300', amber:'border-amber-500/20 bg-amber-500/10 text-amber-300', blue:'border-sky-500/20 bg-sky-500/10 text-sky-300', violet:'border-violet-500/20 bg-violet-500/10 text-violet-300', slate:'border-white/10 bg-white/[0.05] text-[#B3B3B3]' }
function StatusBadge({ tone='slate', className='', children }) { return <Badge variant="outline" className={(badgeTone[tone]||badgeTone.slate) + ' ' + (className||'')}>{children}</Badge> }
function PageHeader({ eyebrow, title, description, actions, meta }) { return (<div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0">{eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">{title}</h1>{description && <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}{meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</div>) }
function SectionTitle({ title, description, actions }) { return (<div className="flex items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-foreground">{title}</h2>{description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}</div>{actions}</div>) }
function Loading({ label='Loading...' }) { return <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"><Loader2 size={22} className="animate-spin" /><p className="text-sm font-medium">{label}</p></div> }
function ErrorState({ error, onRetry, title='Could not load this view' }) { const message = error?.response?.data?.detail || error?.response?.data?.message || error?.message || 'An unexpected error occurred.'; return <div className="flex flex-col items-center justify-center gap-3 py-10 text-center"><AlertTriangle size={22} className="text-rose-400" /><p className="text-sm font-semibold text-foreground">{title}</p><p className="max-w-sm text-xs text-muted-foreground">{message}</p>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div> }
function EmptyState({ icon: Icon, title, description, action }) { return (<div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center"><div className="rounded-2xl bg-muted p-3 text-muted-foreground">{Icon ? <Icon size={22} /> : null}</div><div><p className="text-sm font-semibold text-foreground">{title}</p>{description && <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted-foreground">{description}</p>}</div>{action ? <div>{action}</div> : null}</div>) }
function MetricStrip({ items = [], columns = 4, className = '' }) { const grids = {2:'grid-cols-1 sm:grid-cols-2',3:'grid-cols-1 sm:grid-cols-3',4:'grid-cols-2 xl:grid-cols-4'}; return (<Card className={className}><div className={'grid gap-px bg-border ' + (grids[columns]||grids[4])}>{items.map((item)=>{ const Icon=item.icon; return <div key={item.label} className="min-w-0 bg-card px-4 py-3"><div className="flex items-center justify-between gap-2"><p className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{item.label}</p>{Icon && <span className="rounded-md bg-muted p-1.5 text-muted-foreground"><Icon size={13} /></span>}</div><p className="mt-1.5 text-[22px] font-semibold leading-none tracking-tight text-foreground">{item.value}</p>{item.hint && <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.hint}</p>}</div> })}</div></Card>) }


const RETRAIN_TONE = {
  IDLE: 'slate',
  CHECKING: 'blue',
  TRAINING: 'amber',
  PROMOTED: 'green',
  REJECTED: 'amber',
  ERROR: 'red',
  BOOTSTRAP: 'violet',
  ROLLED_BACK: 'blue',
  UNAVAILABLE: 'slate',
}

const MODEL_STATUS_TONE = {
  ACTIVE: 'green',
  SUPERSEDED: 'slate',
  REJECTED: 'amber',
  FAILED: 'red',
}

function ratio(value, digits = 3) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return Number(value).toFixed(digits)
}

function signed(value, digits = 4) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  const number = Number(value)
  return `${number >= 0 ? '+' : ''}${number.toFixed(digits)}`
}

function matrixCellStyle(value, diagonal) {
  if (diagonal) return 'bg-emerald-50 text-emerald-800 font-semibold dark:bg-emerald-500/10 dark:text-emerald-300'
  if (value > 0) return 'bg-rose-50 text-rose-700 font-semibold dark:bg-rose-500/10 dark:text-rose-300'
  return 'text-slate-300 dark:text-slate-600'
}

function ClassTable({ block, title, description }) {
  if (!block) return null
  return (
    <Card className="p-5">
      <SectionTitle
        title={title}
        description={description}
        actions={<StatusBadge tone="blue">accuracy {formatPercent((block.accuracy || 0) * 100)}</StatusBadge>}
      />
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="py-2 pr-3 font-bold">Label</th>
              <th className="py-2 pr-3 text-right font-bold">Precision</th>
              <th className="py-2 pr-3 text-right font-bold">Recall</th>
              <th className="py-2 pr-3 text-right font-bold">F1</th>
              <th className="py-2 text-right font-bold">Support</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(block.perClass || []).map((row) => (
              <tr key={row.label}>
                <td className="py-2 pr-3 text-xs font-semibold text-slate-800 dark:text-slate-200">{titleCase(row.label)}</td>
                <td className="py-2 pr-3 text-right text-xs text-slate-600 dark:text-slate-400">{ratio(row.precision)}</td>
                <td className="py-2 pr-3 text-right text-xs text-slate-600 dark:text-slate-400">{ratio(row.recall)}</td>
                <td className="py-2 pr-3 text-right text-xs text-slate-600 dark:text-slate-400">{ratio(row.f1)}</td>
                <td className="py-2 text-right text-xs text-slate-600 dark:text-slate-400">{formatNumber(row.support)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function ConfusionMatrix({ block }) {
  if (!block) return null
  return (
    <Card className="p-5">
      <SectionTitle
        title="Confusion matrix"
        description="Rows are the true label, columns are the predicted label. Diagonal cells are correct predictions."
      />
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-center text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 bg-white p-2 text-left text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                true \ predicted
              </th>
              {(block.labels || []).map((label) => (
                <th key={label} className="p-2 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {titleCase(label)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(block.confusionMatrix || []).map((row, rowIndex) => (
              <tr key={block.labels?.[rowIndex] || rowIndex}>
                <th className="sticky left-0 bg-white p-2 text-left text-[11px] font-semibold text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  {titleCase(block.labels?.[rowIndex] || `class ${rowIndex}`)}
                </th>
                {row.map((value, colIndex) => (
                  <td key={colIndex} className="p-1">
                    <span className={`block rounded-md px-2 py-1.5 ${matrixCellStyle(value, rowIndex === colIndex)}`}>
                      {value}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

export default function MlEvaluationPage() {
  const { activeProduct } = useProducts()
  const { isAdmin } = useAuth()
  const productId = activeProduct?.id
  const location = useLocation()

  const [busy, setBusy] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [actionMessage, setActionMessage] = useState(null)

  const { data, loading, error, reload } = useAsync(async () => {
    const requests = [
      api.get('/ml/status'),
      api.get('/ml/metrics'),
      api.get('/ml/training/status'),
      api.get('/ml/models/active'),
      api.get('/ml/models/history', { params: { limit: 25 } }),
    ]
    if (productId) requests.push(api.get(`/products/${productId}/ml/comparison`))
    const [status, metrics, training, active, history, comparison] = await Promise.all(requests)
    return {
      status: status.data,
      metrics: metrics.data,
      training: training.data,
      active: active.data,
      history: history.data,
      comparison: comparison?.data || null,
    }
  }, [productId])

  // Hash links from the sidebar (Model Versions, Training History) resolve to
  // sections on this page. Scroll after render so the target is mounted.
  useEffect(() => {
    if (!location.hash || !data) return undefined
    const id = location.hash.slice(1)
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [location.hash, data])

  if (loading && !data) return <Loading label="Loading model evaluation…" full />
  if (error) return <ErrorState error={error} onRetry={reload} />

  const { status, metrics, training, active, history, comparison } = data
  const available = metrics.available
  const activeMetrics = active?.metrics || {}
  const evaluationDataset = activeMetrics.evaluationDataset || metrics.evaluationDataset || null
  const categoryBlock = activeMetrics.categoryModel || null
  const activeEntry = active?.activeEntry || null
  const promotion = activeMetrics.promotion || activeEntry?.promotion || null
  const rule = training?.promotionRule || {}
  const historyRows = Array.isArray(history?.history) ? history.history : []
  const activeVersion = active?.activeVersion || training?.activeVersion || metrics.activeVersion || null
  const historyAvailable = history?.available !== false
  const lastDecision = training?.lastDecision || (promotion?.promoted ? 'PROMOTED' : promotion ? 'REJECTED' : null)
  const retrainStatus = training?.status || 'UNAVAILABLE'
  const retrainEnabled = training?.enabled
  const trainingRecovered = retrainStatus === 'ERROR' || retrainStatus === 'REJECTED'

  async function runRetrain(force) {
    setBusy(force ? 'force' : 'gated')
    setActionError(null)
    setActionMessage(null)
    try {
      const { data: result } = await api.post(`/admin/ml/retrain?force=${force}`)
      if (result?.triggered) {
        setActionMessage(
          result.promoted
            ? `Promoted challenger ${result.version}. The champion was switched atomically after evaluation.`
            : `Challenger ${result.version || ''} was rejected. ${result.reason || 'The current champion remains active.'}`,
        )
      } else {
        setActionMessage(result?.reason || 'Retraining did not trigger. The threshold has not been reached.')
      }
      await reload()
    } catch (err) {
      setActionError(err?.response?.data?.message || err?.message || 'The retraining request failed.')
    } finally {
      setBusy(null)
    }
  }

  async function rollbackTo(version) {
    if (!window.confirm(`Roll back the active champion to version ${version}? The current champion will be kept and can be restored later.`)) {
      return
    }
    setBusy(`rollback:${version}`)
    setActionError(null)
    setActionMessage(null)
    try {
      await api.post(`/admin/ml/models/${version}/rollback`)
      setActionMessage(`Rolled back to ${version}. The model was smoke-tested before it became active.`)
      await reload()
    } catch (err) {
      setActionError(err?.response?.data?.message || err?.message || 'The rollback request failed.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="ML evaluation"
        title="Local model evaluation"
        description="Champion/challenger evaluation computed by the Python scikit-learn service on a frozen test set. Training only uses Gemini teacher labels; local-model predictions are never treated as labels."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={reload}>
              <RefreshCw size={14} /> Refresh
            </Button>
            {isAdmin && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={busy === 'gated'}
                  disabled={Boolean(busy)}
                  onClick={() => runRetrain(false)}
                >
                  <PlayCircle size={14} /> Run retrain check
                </Button>
                <Button
                  size="sm"
                  loading={busy === 'force'}
                  disabled={Boolean(busy)}
                  onClick={() => runRetrain(true)}
                >
                  <Sparkles size={14} /> Force retrain
                </Button>
              </>
            )}
          </div>
        }
      />

      {actionError && (
        <Alert tone="red" title="Model management request failed">
          {actionError}
        </Alert>
      )}
      {actionMessage && (
        <Alert tone="green" title="Model management">
          {actionMessage}
        </Alert>
      )}

      {evaluationDataset ? (
        evaluationDataset.humanAdjudicated ? (
          <Alert tone="green" title="Frozen human-adjudicated test set">
            Both the champion and challenger are scored on the same human-adjudicated test set
            ({formatNumber(evaluationDataset.size)} records, fingerprint <code>{evaluationDataset.fingerprint}</code>).
          </Alert>
        ) : (
          <Alert tone="amber" title="Evaluation uses teacher labels, not human adjudication">
            The frozen test set contains Gemini teacher labels, not human-adjudicated ground truth. Comparisons are
            reproducible and leakage-free, but they do not prove human-level correctness.
            {training?.requireHumanAdjudicatedTest
              ? ' Automatic promotion is currently blocked until a human-adjudicated test set is configured.'
              : ' Promotion thresholds still apply, and the limitation is recorded with every version.'}
          </Alert>
        )
      ) : null}

      {metrics.datasetType === 'SYNTHETIC' ? (
        <Alert tone="amber" title="Synthetic training data">
          The active classifier was trained on a hand-written, <strong>synthetic</strong> labelled dataset. The metrics
          below are real holdout measurements for that synthetic dataset, not production accuracy on live feedback.
        </Alert>
      ) : null}

      <MetricStrip
        items={[
          {
            label: 'Service status',
            value: status.reachable ? 'Reachable' : 'Offline',
            hint: status.baseUrl || '—',
            icon: status.reachable ? CheckCircle2 : XCircle,
            tone: status.reachable ? 'green' : 'red',
          },
          {
            label: 'Active champion',
            value: activeVersion ? activeVersion : '—',
            hint: activeEntry?.trainedAt ? `trained ${relativeTime(activeEntry.trainedAt)}` : 'from the version registry',
            icon: Layers,
            tone: 'violet',
          },
          {
            label: 'Automatic retraining',
            value: retrainEnabled === false ? 'Disabled' : titleCase(retrainStatus),
            hint: training?.checkIntervalSeconds ? `checked every ${Math.round(training.checkIntervalSeconds / 60)}m` : '—',
            icon: Sparkles,
            tone: retrainStatus === 'PROMOTED' ? 'green' : trainingRecovered ? 'amber' : 'brand',
          },
          {
            label: 'New labels since training',
            value: formatNumber(
              training?.eligibleLabels != null && training?.lastEvaluatedLabelCount != null
                ? Math.max(0, training.eligibleLabels - training.lastEvaluatedLabelCount)
                : null,
            ),
            hint: training?.labelsUntilRetrain != null
              ? `${formatNumber(training.labelsUntilRetrain)} until next retrain`
              : `next threshold ${formatNumber(training?.nextThreshold)}`,
            icon: TrendingUp,
            tone: 'amber',
          },
        ]}
        columns={4}
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card id="training" className="scroll-mt-24 p-5 xl:col-span-1">
          <SectionTitle
            title="Retraining status"
            description="Persisted state from MySQL and the model registry"
            actions={<StatusBadge tone={RETRAIN_TONE[retrainStatus] || 'slate'}>{titleCase(retrainStatus)}</StatusBadge>}
          />
          <dl className="mt-4 space-y-2 text-sm">
            {[
              ['Automatic retraining', retrainEnabled === false ? 'Disabled' : 'Enabled'],
              ['Retrain threshold', formatNumber(training?.threshold)],
              ['Minimum dataset', formatNumber(training?.minDatasetSize)],
              ['Eligible teacher labels', formatNumber(training?.eligibleLabels)],
              ['Counted at last training', formatNumber(training?.lastEvaluatedLabelCount)],
              ['Next threshold', formatNumber(training?.nextThreshold)],
              ['Last checked', training?.lastCheckedAt ? formatDate(training.lastCheckedAt, true) : '—'],
              ['Last training started', training?.lastTrainingStartedAt ? formatDate(training.lastTrainingStartedAt, true) : '—'],
              ['Last training finished', training?.lastTrainingFinishedAt ? formatDate(training.lastTrainingFinishedAt, true) : '—'],
            ].map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2 dark:border-slate-800">
                <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
                <dd className="max-w-[60%] break-words text-right text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {value ?? '—'}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-950/40 dark:text-slate-400">
            <p className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
              <Clock size={12} /> Last reason
            </p>
            <p className="mt-1">{training?.lastReason || 'No retraining check has completed yet.'}</p>
            {training?.lastError && <p className="mt-1 text-rose-600 dark:text-rose-400">{training.lastError}</p>}
          </div>
        </Card>

        <Card className="p-5 xl:col-span-2">
          <SectionTitle
            title="Promotion rule"
            description="Challenger vs champion on the same frozen test set"
            actions={lastDecision ? <StatusBadge tone={lastDecision === 'PROMOTED' ? 'green' : 'amber'}>{titleCase(lastDecision)}</StatusBadge> : null}
          />
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-950/40">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Primary metric</p>
              <p className="mt-1 text-sm font-bold text-slate-800 dark:text-slate-200">Sentiment macro-F1</p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Minimum {ratio(rule.minSentimentMacroF1)} · max drop {ratio(rule.maxSentimentF1Drop)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-950/40">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Guardrail metric</p>
              <p className="mt-1 text-sm font-bold text-slate-800 dark:text-slate-200">Category macro-F1</p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Minimum {ratio(rule.minCategoryMacroF1)} · max drop {ratio(rule.maxCategoryF1Drop)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-950/40">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Minimum improvement</p>
              <p className="mt-1 text-sm font-bold text-slate-800 dark:text-slate-200">{ratio(rule.minImprovement)}</p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">At least one macro-F1 must improve by this much.</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-950/40">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Minority guardrails</p>
              <p className="mt-1 text-sm font-bold text-slate-800 dark:text-slate-200">max class F1 drop {ratio(rule.maxClassF1Drop)}</p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {(rule.guardrailClasses || []).join(', ') || 'No guardrail classes configured'}
              </p>
            </div>
          </div>

          {promotion ? (
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={promotion.promoted ? 'green' : 'amber'}>
                  {promotion.promoted ? 'Challenger promoted' : 'Challenger rejected'}
                </StatusBadge>
                {activeEntry?.version && <StatusBadge tone="violet">version {activeEntry.version}</StatusBadge>}
                {promotion.evaluationDatasetKind && <StatusBadge tone="slate">{titleCase(promotion.evaluationDatasetKind)}</StatusBadge>}
                {promotion.humanAdjudicated ? (
                  <StatusBadge tone="green">human adjudicated</StatusBadge>
                ) : (
                  <StatusBadge tone="amber">teacher labels</StatusBadge>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/40">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Challenger sentiment F1</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{ratio(promotion.candidateSentimentMacroF1)}</p>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/40">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Champion sentiment F1</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{ratio(promotion.activeSentimentMacroF1)}</p>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/40">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Sentiment delta</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{signed(promotion.sentimentMacroF1Delta)}</p>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/40">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Challenger category F1</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{ratio(promotion.candidateCategoryMacroF1)}</p>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/40">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Champion category F1</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{ratio(promotion.activeCategoryMacroF1)}</p>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/40">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Category delta</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{signed(promotion.categoryMacroF1Delta)}</p>
                </div>
              </div>
              <p className="rounded-xl bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-950/40 dark:text-slate-400">
                {promotion.reason}
              </p>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              No challenger decision has been recorded yet. The scheduler will evaluate the next challenger on the same
              frozen test set before any promotion.
            </p>
          )}
        </Card>
      </div>

      {!available ? (
        <Card>
          <EmptyState
            icon={Server}
            title="ML service metrics are not available"
            description={
              metrics.notes?.[0] ||
              'Start the Python service with "uvicorn app.main:app --port 8000" from the ml-service folder and refresh. No metrics are fabricated when the service is offline.'
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="p-5 xl:col-span-1">
              <SectionTitle title="Active champion" description="Artifacts currently serving predictions" />
              <dl className="mt-4 space-y-2 text-sm">
                {[
                  ['Version', activeEntry?.version || activeVersion || '—'],
                  ['Status', activeEntry?.status || '—'],
                  ['Dataset', activeMetrics.dataset || metrics.dataset || '—'],
                  ['Dataset type', activeMetrics.datasetType || metrics.datasetType || '—'],
                  ['Trained at', activeMetrics.trainedAt ? formatDate(activeMetrics.trainedAt, true) : '—'],
                  ['Training records', formatNumber(activeMetrics.trainSize ?? metrics.trainSize)],
                  ['Test records', formatNumber(activeMetrics.testSize ?? metrics.testSize)],
                  ['Evaluation set', evaluationDataset ? titleCase(evaluationDataset.kind) : '—'],
                  ['Human adjudicated', evaluationDataset ? (evaluationDataset.humanAdjudicated ? 'Yes' : 'No') : '—'],
                  ['Dataset fingerprint', evaluationDataset?.fingerprint || activeMetrics.datasetFingerprint || '—'],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2 dark:border-slate-800">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
                    <dd className="max-w-[62%] break-words text-right text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {value ?? '—'}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[
                  ['Precision', metrics.macroPrecision],
                  ['Recall', metrics.macroRecall],
                  ['F1', metrics.macroF1],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-slate-50 py-2 dark:bg-slate-950/40">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{Number(value || 0).toFixed(3)}</p>
                  </div>
                ))}
              </div>
            </Card>

            <ClassTable
              block={metrics}
              title="Sentiment per-class metrics"
              description="Precision, recall and F1 on the frozen evaluation set"
            />
            {categoryBlock ? (
              <ClassTable
                block={categoryBlock}
                title="Category per-class metrics"
                description="Category is a guardrail metric for promotion"
              />
            ) : (
              <Card className="p-5">
                <SectionTitle title="Category per-class metrics" description="Not reported by the active model" />
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                  The active model metrics do not include category per-class results.
                </p>
              </Card>
            )}
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <ConfusionMatrix block={metrics} />
            {categoryBlock ? <ConfusionMatrix block={categoryBlock} /> : null}
          </div>
        </>
      )}

      <Card id="versions" className="scroll-mt-24 p-5">
        <SectionTitle
          title="Model version history"
          description="Every attempt is recorded with its evaluation, promotion status and rejection reason"
          actions={
            <StatusBadge tone="slate">
              <History size={12} className="mr-1 inline" /> {formatNumber(historyRows.length)} versions
            </StatusBadge>
          }
        />
        {!historyAvailable ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            {history?.message || 'Model history is unavailable while the ML service is offline.'}
          </p>
        ) : historyRows.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            No model versions have been recorded yet. The first bootstrap or retrain will create one.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-bold">Version</th>
                  <th className="py-2 pr-3 font-bold">Status</th>
                  <th className="py-2 pr-3 font-bold">Trained</th>
                  <th className="py-2 pr-3 text-right font-bold">Sentiment F1</th>
                  <th className="py-2 pr-3 text-right font-bold">Category F1</th>
                  <th className="py-2 pr-3 font-bold">Dataset</th>
                  <th className="py-2 pr-3 font-bold">Decision</th>
                  <th className="py-2 text-right font-bold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {historyRows.map((row) => {
                  const isActive = row.version === activeVersion
                  const restorable = row.promoted || row.status === 'SUPERSEDED' || row.status === 'ACTIVE'
                  return (
                    <tr key={row.version} className={isActive ? 'bg-emerald-50/40 dark:bg-emerald-500/5' : undefined}>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">{row.version}</span>
                          {isActive && <StatusBadge tone="green">active</StatusBadge>}
                        </div>
                        {row.previousChampionVersion && (
                          <p className="mt-0.5 text-[10px] text-slate-400">previous: {row.previousChampionVersion}</p>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <StatusBadge tone={MODEL_STATUS_TONE[row.status] || 'slate'}>{titleCase(row.status)}</StatusBadge>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-600 dark:text-slate-400">
                        {row.trainedAt ? formatDate(row.trainedAt, true) : '—'}
                        {row.trainingDurationMs != null && (
                          <p className="mt-0.5 text-[10px] text-slate-400">{formatNumber(Math.round(row.trainingDurationMs / 1000))}s</p>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-xs text-slate-600 dark:text-slate-400">{ratio(row.sentimentMacroF1)}</td>
                      <td className="py-2.5 pr-3 text-right text-xs text-slate-600 dark:text-slate-400">{ratio(row.categoryMacroF1)}</td>
                      <td className="py-2.5 pr-3 text-xs text-slate-600 dark:text-slate-400">
                        {row.evaluationDatasetKind ? titleCase(row.evaluationDatasetKind) : row.datasetType || '—'}
                        {row.humanAdjudicated ? (
                          <p className="mt-0.5 text-[10px] text-emerald-600 dark:text-emerald-400">human adjudicated</p>
                        ) : (
                          <p className="mt-0.5 text-[10px] text-slate-400">teacher labels</p>
                        )}
                      </td>
                      <td className="max-w-[260px] py-2.5 pr-3 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                        {row.promoted ? (
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">Promoted</span>
                        ) : (
                          <span className="font-semibold text-amber-700 dark:text-amber-400">Rejected</span>
                        )}
                        {row.promotionReason && <p className="mt-0.5">{row.promotionReason}</p>}
                      </td>
                      <td className="py-2.5 text-right">
                        {isAdmin && restorable && !isActive ? (
                          <Button
                            variant="secondary"
                            size="xs"
                            loading={busy === `rollback:${row.version}`}
                            disabled={Boolean(busy)}
                            onClick={() => rollbackTo(row.version)}
                          >
                            <RotateCcw size={12} /> Roll back
                          </Button>
                        ) : (
                          <span className="text-[10px] text-slate-400">{isActive ? 'in use' : '—'}</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {!isAdmin && (
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldAlert size={12} /> Retraining and rollback require the ADMIN role.
          </p>
        )}
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-5">
          <SectionTitle title="Evaluation notes" description="Reproduced verbatim from the ML service" />
          <ul className="mt-3 space-y-2">
            {(metrics.notes || []).map((note) => (
              <li key={note} className="flex items-start gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                <ShieldAlert size={14} className="mt-0.5 shrink-0 text-slate-400" />
                {note}
              </li>
            ))}
          </ul>
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-950/40 dark:text-slate-400">
            <p className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
              <FlaskConical size={12} /> Reproduce locally
            </p>
            <p className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">cd ml-service &amp;&amp; python -m app.train</p>
            <p className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">python -m pytest -q</p>
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle
            title="LLM vs local baseline"
            description={comparison ? 'Agreement measured from stored analysis runs' : 'Select a product to compare providers'}
          />
          {!comparison ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">No product workspace is selected.</p>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/40">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Records compared</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{formatNumber(comparison.feedbackCompared)}</p>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/40">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Category comparisons</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{formatNumber(comparison.categoryComparisons)}</p>
                </div>
                <div className="rounded-lg bg-emerald-50 px-3 py-2 dark:bg-emerald-500/10">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">Sentiment agreement</p>
                  <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">{formatPercent(comparison.sentimentAgreementPercent)}</p>
                </div>
                <div className="rounded-lg bg-sky-50 px-3 py-2 dark:bg-sky-500/10">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-400">Category agreement</p>
                  <p className="text-sm font-bold text-sky-800 dark:text-sky-300">{formatPercent(comparison.categoryAgreementPercent)}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="violet">Gemini runs {formatNumber(comparison.geminiAnalyses)}</StatusBadge>
                <StatusBadge tone="slate">Local runs {formatNumber(comparison.localAnalyses)}</StatusBadge>
              </div>
              <p className="rounded-xl bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-950/40 dark:text-slate-400">
                {comparison.note}
              </p>
            </div>
          )}
        </Card>
      </div>

      <Alert tone="blue" title="What this page does and does not prove">
        These metrics describe a frozen evaluation set and, for the agreement figures, consistency between providers on
        stored feedback. {evaluationDataset?.humanAdjudicated
          ? 'The evaluation labels are human-adjudicated.'
          : 'The evaluation labels are Gemini teacher labels, not human-adjudicated ground truth.'}{' '}
        Neither is a substitute for evaluating the system against a labelled sample of your own customer data before
        production use.
      </Alert>
    </div>
  )
}
