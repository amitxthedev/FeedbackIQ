import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from './AuthContext'

const ACTIVE_PRODUCT_KEY = 'feedbackiq.activeProductId'

const ProductContext = createContext(null)

export function ProductProvider({ children }) {
  const { isAuthenticated } = useAuth()
  const [products, setProducts] = useState([])
  const [activeId, setActiveId] = useState(() => {
    const stored = localStorage.getItem(ACTIVE_PRODUCT_KEY)
    return stored ? Number(stored) : null
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    if (!isAuthenticated) return []
    setLoading(true)
    setError(null)
    try {
      const { data } = await api.get('/products/all')
      const list = Array.isArray(data) ? data : []
      setProducts(list)
      setActiveId((current) => {
        const exists = list.some((product) => product.id === current)
        const next = exists ? current : (list[0]?.id ?? null)
        if (next) localStorage.setItem(ACTIVE_PRODUCT_KEY, String(next))
        else localStorage.removeItem(ACTIVE_PRODUCT_KEY)
        return next
      })
      return list
    } catch (err) {
      setError(err)
      return []
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (isAuthenticated) {
      refresh()
    } else {
      setProducts([])
      setActiveId(null)
    }
  }, [isAuthenticated, refresh])

  const selectProduct = useCallback((id) => {
    const numeric = Number(id)
    setActiveId(numeric)
    localStorage.setItem(ACTIVE_PRODUCT_KEY, String(numeric))
  }, [])

  const activeProduct = useMemo(
    () => products.find((product) => product.id === activeId) || null,
    [products, activeId],
  )

  const value = useMemo(
    () => ({
      products,
      activeProduct,
      activeId,
      loading,
      error,
      refresh,
      selectProduct,
      setProducts,
    }),
    [products, activeProduct, activeId, loading, error, refresh, selectProduct],
  )

  return <ProductContext.Provider value={value}>{children}</ProductContext.Provider>
}

export function useProducts() {
  const context = useContext(ProductContext)
  if (!context) throw new Error('useProducts must be used inside ProductProvider')
  return context
}