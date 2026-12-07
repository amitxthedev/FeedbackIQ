import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Minimal async data hook. Re-runs when any dependency changes and exposes a
 * reload function for user-triggered or live refreshes.
 *
 * Background refreshes keep the previous data on screen: `loading` is only true
 * while there is nothing to render yet, and `refreshing` reports silent updates.
 * That stops live SSE/poll-driven reloads from replacing the whole page with a
 * loading screen. A dependency change (for example switching products) does a
 * clean reload, because the old data no longer belongs to the new context.
 */
export function useAsync(fn, deps = [], { immediate = true } = {}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(immediate)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [refreshError, setRefreshError] = useState(null)
  const fnRef = useRef(fn)
  fnRef.current = fn
  const dataRef = useRef(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const run = useCallback(async (options) => {
    // `reload` is also passed straight to onClick handlers, so `options` may be a
    // React event. Only the explicit { reset: true } call from the dependency
    // effect clears the current data.
    const shouldReset = options === true || options?.reset === true
    if (shouldReset) {
      dataRef.current = null
      setData(null)
      setError(null)
    }
    const hasData = dataRef.current !== null
    if (hasData) setRefreshing(true)
    else setLoading(true)
    setError(null)
    setRefreshError(null)
    try {
      const result = await fnRef.current()
      if (mounted.current) {
        dataRef.current = result
        setData(result)
      }
      return result
    } catch (err) {
      if (mounted.current) {
        // A failed background refresh must not replace a usable page with an error
        // screen; only a failed initial load does that.
        if (dataRef.current === null) setError(err)
        else setRefreshError(err)
      }
      return undefined
    } finally {
      if (mounted.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    if (immediate) run({ reset: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, loading, refreshing, error, refreshError, reload: run, setData }
}

export function useDebounced(value, delay = 350) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}
