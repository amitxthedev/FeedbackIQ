import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, tokenStore, userStore } from '../lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => userStore.get())
  const [token, setToken] = useState(() => tokenStore.get())
  const [loading, setLoading] = useState(Boolean(tokenStore.get()))

  useEffect(() => {
    let cancelled = false
    if (!tokenStore.get()) {
      setLoading(false)
      return () => {
        cancelled = true
      }
    }
    api
      .get('/auth/me')
      .then(({ data }) => {
        if (cancelled) return
        setUser(data)
        userStore.set(data)
      })
      .catch(() => {
        if (cancelled) return
        tokenStore.clear()
        userStore.clear()
        setUser(null)
        setToken(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const applySession = useCallback((data) => {
    tokenStore.set(data.token)
    userStore.set(data.user)
    setToken(data.token)
    setUser(data.user)
    return data.user
  }, [])

  const login = useCallback(
    async (email, password) => {
      const { data } = await api.post('/auth/login', { email, password })
      return applySession(data)
    },
    [applySession],
  )

  const register = useCallback(
    async (fullName, email, password) => {
      const { data } = await api.post('/auth/register', { fullName, email, password })
      return applySession(data)
    },
    [applySession],
  )

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      // The token is stateless; clearing local storage is enough.
    }
    tokenStore.clear()
    userStore.clear()
    setUser(null)
    setToken(null)
  }, [])

  const updateUser = useCallback((nextUser) => {
    userStore.set(nextUser)
    setUser(nextUser)
  }, [])

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(token && user),
      isAdmin: Boolean(user?.roles?.includes('ADMIN')),
      login,
      register,
      logout,
      updateUser,
    }),
    [user, token, loading, login, register, logout, updateUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}