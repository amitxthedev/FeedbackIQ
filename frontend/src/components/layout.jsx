import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  BarChart3,
  Bell,
  Boxes,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Database,
  FileUp,
  FlaskConical,
  Gauge,
  History,
  Inbox,
  LayoutDashboard,
  Lightbulb,
  LineChart,
  LogOut,
  ScanSearch,
  Settings2,
  ShieldCheck,
  Sparkles,
  Tags,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useProducts } from '../context/ProductContext'
import { useToast } from '../context/ToastContext'
import { api } from '../lib/api'
import { classNames, initials, relativeTime, titleCase } from '../lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

const badgeTone = {
  green: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  red: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
  amber: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  blue: 'border-sky-500/20 bg-sky-500/10 text-sky-300',
  violet: 'border-violet-500/20 bg-violet-500/10 text-violet-300',
  slate: 'border-white/10 bg-white/[0.05] text-[#B3B3B3]',
}
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarGroupContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarInset, SidebarTrigger, useSidebar } from './ui/sidebar'

const navGroups = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Overview', icon: Gauge, end: true },
      { to: 'feedback', label: 'Feedback', icon: Inbox, productScoped: true },
      { to: 'issues', label: 'Categories', icon: Tags, productScoped: true },
      { to: '', label: 'Analytics', icon: LineChart, productScoped: true, end: true },
      { to: 'features', label: 'Feature Requests', icon: Lightbulb, productScoped: true },
      { to: 'assistant', label: 'Ask AI', icon: Sparkles, productScoped: true },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: 'analysis', label: 'AI Analysis', icon: ScanSearch, productScoped: true },
      { to: 'analytics', label: 'Sentiment Analysis', icon: BarChart3, productScoped: true },
      { to: '/ml', label: 'ML Evaluation', icon: FlaskConical, adminOnly: true },
      { to: '/ml', hash: '#versions', label: 'Model Versions', icon: History, adminOnly: true },
      { to: '/ml', hash: '#training', label: 'Training History', icon: Activity, adminOnly: true },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/products', label: 'Products', icon: Boxes, end: true },
      { to: '/imports', label: 'Data Imports', icon: FileUp },
      { to: '/sources', label: 'Data Sources', icon: Database, adminOnly: true },
      { to: '/settings', label: 'Settings', icon: Settings2 },
    ],
  },
]

const routeLabels = {
  dashboard: 'Overview',
  products: 'Products',
  feedback: 'Feedback',
  issues: 'Categories',
  features: 'Feature Requests',
  analytics: 'Sentiment Analysis',
  analysis: 'AI Analysis',
  assistant: 'Ask AI',
  sources: 'Data Sources',
  imports: 'Data Imports',
  ml: 'ML Evaluation',
  settings: 'Settings',
  admin: 'Admin Panel',
}

function navTarget(item, productBase) {
  if (!item.productScoped) return item.to
  if (!productBase) return null
  return item.to ? `${productBase}/${item.to}` : productBase
}

function navIsActive(item, target, pathname, hash) {
  if (!target) return false
  if (item.hash) return pathname === item.to && hash === item.hash
  if (item.to === '/ml') return pathname === '/ml' && hash !== '#versions' && hash !== '#training'
  if (item.to === '' && item.productScoped) return pathname === target
  if (item.end) return pathname === target
  return pathname === target || pathname.startsWith(`${target}/`)
}

function buildTrail(pathname, activeProduct) {
  const segments = pathname.split('/').filter(Boolean)
  if (!segments.length) return [{ label: 'Dashboard' }]

  if (segments[0] === 'products') {
    if (segments.length === 1) return [{ label: 'Products' }]
    if (segments.length === 2) {
      return [
        { label: 'Products', to: '/products' },
        { label: activeProduct?.name || 'Product' },
      ]
    }
    const sub = segments[2]
    const subLabel = routeLabels[sub] || titleCase(sub.replace(/-/g, ' '))
    if (sub === 'feedback' && segments[3]) {
      return [
        { label: 'Products', to: '/products' },
        { label: activeProduct?.name || 'Product', to: `/products/${segments[1]}` },
        { label: 'Feedback', to: `/products/${segments[1]}/feedback` },
        { label: `Record #${segments[3]}` },
      ]
    }
    return [
      { label: 'Products', to: '/products' },
      { label: activeProduct?.name || 'Product', to: `/products/${segments[1]}` },
      { label: subLabel },
    ]
  }

  if (segments[0] === 'feedback' && segments[1]) {
    return [
      { label: 'Feedback', to: '/products' },
      { label: `Record #${segments[1]}` },
    ]
  }

  return [{ label: routeLabels[segments[0]] || titleCase(segments[0].replace(/-/g, ' ')) }]
}

export function ProtectedRoute({ adminOnly = false }) {
  const { isAuthenticated, loading, isAdmin } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black">
        <div className="flex flex-col items-center gap-3 text-[#8A8A8A]">
          <Activity className="animate-pulse text-white" size={28} />
          <p className="text-sm font-medium">Restoring your session...</p>
        </div>
      </div>
    )
  }
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (adminOnly && !isAdmin) return <Navigate to="/dashboard" replace />
  return <Outlet />
}

function ProductSwitcher() {
  const { products, activeProduct, selectProduct } = useProducts()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    function onClick(event) {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  if (!products.length) return null

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2.5 rounded-xl border border-white/15 bg-white px-2.5 py-2 text-left text-black transition-colors hover:bg-[#E6E6E6]"
        aria-expanded={open}
        aria-label="Switch product workspace"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/[0.06] text-[11px] font-semibold text-black ring-1 ring-inset ring-black/[0.10]">
          {activeProduct ? initials(activeProduct.name) : 'P'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-black/60">Active product</span>
          <span className="block truncate text-sm font-semibold text-black">
            {activeProduct?.name || 'Select a product'}
          </span>
        </span>
        <ChevronsUpDown size={14} className="shrink-0 text-black/60" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-white/[0.10] bg-[#101010] p-1 shadow-2xl shadow-black/60">
          <p className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#777]">
            Switch workspace
          </p>
          {products.map((product) => {
            const selected = product.id === activeProduct?.id
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => {
                  selectProduct(product.id)
                  // Keep the user on the same product-scoped page when switching workspaces.
                  const match = location.pathname.match(/^\/products\/\d+(\/.*)$/)
                  if (match) navigate(`/products/${product.id}${match[1] || ''}`)
                  setOpen(false)
                }}
                className={classNames(
                  'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                  selected ? 'bg-white text-black' : 'bg-transparent text-[#D4D4D4] hover:bg-white/10 hover:text-white',
                )}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-white/[0.06] text-[10px] font-semibold text-[#D4D4D4] ring-1 ring-inset ring-white/[0.08]">
                  {initials(product.name)}
                </span>
                <span className="min-w-0 flex-1 truncate">{product.name}</span>
                {product.demoData && <Badge variant="outline" className={badgeTone.violet}>Demo</Badge>}
                {selected && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function NotificationsMenu() {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [unread, setUnread] = useState(0)
  const [loading, setLoading] = useState(false)
  const ref = useRef(null)

  const load = async () => {
    setLoading(true)
    try {
      const [listResponse, countResponse] = await Promise.all([
        api.get('/notifications', { params: { size: 8 } }),
        api.get('/notifications/unread-count'),
      ])
      setItems(listResponse.data.content || [])
      setUnread(countResponse.data.unread || 0)
    } catch {
      // Notifications are non-critical; leave the menu empty on failure.
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 60000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    function onClick(event) {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const markRead = async (id) => {
    try {
      await api.post(`/notifications/${id}/read`)
      setItems((current) => current.map((item) => (item.id === id ? { ...item, read: true } : item)))
      setUnread((value) => Math.max(0, value - 1))
    } catch {
      // Ignore.
    }
  }

  const markAllRead = async () => {
    const pending = items.filter((item) => !item.read)
    await Promise.all(pending.map((item) => api.post(`/notifications/${item.id}/read`).catch(() => null)))
    setItems((current) => current.map((item) => ({ ...item, read: true })))
    setUnread(0)
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative rounded-lg bg-white p-2 text-black transition-colors hover:bg-[#E6E6E6]"
        aria-label="Notifications"
        aria-expanded={open}
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white ring-2 ring-black">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-white/[0.10] bg-[#0D0D0D] shadow-2xl shadow-black/60">
          <div className="flex items-center justify-between border-b border-white/[0.08] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-white">Notifications</p>
              {unread > 0 && <Badge variant="outline" className={badgeTone.red}>{unread} new</Badge>}
            </div>
            <span className="text-[11px] text-[#777]">{loading ? 'Refreshing...' : 'Live'}</span>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-[#8A8A8A]">No notifications yet.</p>
            )}
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => markRead(item.id)}
                className={classNames(
                  'block w-full border-b border-white/[0.06] px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.06]',
                  !item.read && 'bg-white/[0.04]',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-[#EAEAEA]">{item.title}</p>
                  {!item.read && <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-white" />}
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[#A3A3A3]">{item.message}</p>
                <p className="mt-1 text-[10px] text-[#777]">{relativeTime(item.createdAt)}</p>
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between bg-white/[0.02] px-3.5 py-2">
            <span className="text-[11px] text-[#8A8A8A]">
              {items.length === 0 ? 'Nothing to review' : `${items.length} recent`}
            </span>
            {unread > 0 ? (
              <button
                type="button"
                onClick={markAllRead}
                className="rounded-md bg-white px-2 py-1 text-[11px] font-medium text-black hover:bg-[#E6E6E6]"
              >
                Mark all read
              </button>
            ) : (
              <span className="text-[11px] text-[#777]">All caught up</span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function UserMenu() {
  const { user, isAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    function onClick(event) {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const handleLogout = async () => {
    setOpen(false)
    await logout()
    toast.info('You have been signed out.')
    navigate('/login')
  }

  const roles = user.roles || []

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-1.5 transition-colors hover:bg-white/[0.06]"
        aria-label="Account menu"
        aria-expanded={open}
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-[11px] font-semibold text-white ring-1 ring-inset ring-white/[0.12]">
          {initials(user.fullName)}
        </span>
        <span className="hidden text-left md:block">
          <span className="block max-w-[10rem] truncate text-xs font-semibold text-[#EAEAEA]">{user.fullName}</span>
          <span className="block max-w-[10rem] truncate text-[10px] text-[#8A8A8A]">
            {roles.map(titleCase).join(', ') || 'Member'}
          </span>
        </span>
        <ChevronDown size={14} className={classNames('hidden shrink-0 text-[#777] transition-transform md:block', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-xl border border-white/[0.10] bg-[#0D0D0D] shadow-2xl shadow-black/60">
          <div className="border-b border-white/[0.08] px-3.5 py-3">
            <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
            <p className="truncate text-[11px] text-[#8A8A8A]">{user.email}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {roles.map((role) => (
                <Badge key={role} variant="outline" className={role === 'ADMIN' ? badgeTone.green : badgeTone.slate}>
                  {titleCase(role)}
                </Badge>
              ))}
            </div>
          </div>
          <div className="p-1">
            <Link
              to="/settings"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-[#D4D4D4] transition-colors hover:bg-white/[0.05] hover:text-white"
            >
              <Settings2 size={15} className="text-[#777]" /> Account settings
            </Link>
            {isAdmin && (
              <Link
                to="/admin"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-[#D4D4D4] transition-colors hover:bg-white/[0.05] hover:text-white"
              >
                <ShieldCheck size={15} className="text-[#777]" /> Admin panel
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 rounded-lg bg-white px-2.5 py-2 text-left text-sm text-black transition-colors hover:bg-[#E6E6E6]"
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function AppSidebar() {
  const { user, isAdmin, logout } = useAuth()
  const { activeProduct } = useProducts()
  const navigate = useNavigate()
  const toast = useToast()
  const location = useLocation()
  const { setOpenMobile } = useSidebar()
  const onClose = () => setOpenMobile(false)

  const handleLogout = async () => {
    await logout()
    toast.info('You have been signed out.')
    navigate('/login')
  }

  const productBase = activeProduct ? `/products/${activeProduct.id}` : null

  return (
    <Sidebar>
      <SidebarHeader className="border-b border-white/[0.08] px-4 py-0">
        <div className="flex h-16 items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-2.5" onClick={onClose}>
            <img src="/Brandlogo.svg" alt="FeedbackIQ logo" className="h-8 w-8" />
            <span className="leading-tight">
              <img src="/Brandname.svg" alt="FeedbackIQ" className="h-4 w-auto" />
              <span className="mt-1 block text-[10px] font-medium uppercase tracking-[0.16em] text-[#777]">Product intelligence</span>
            </span>
          </Link>
          <button type="button" onClick={onClose} className="rounded-lg bg-white p-1.5 text-black transition-colors hover:bg-[#E6E6E6] lg:hidden" aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
      </SidebarHeader>

      <div className="border-b border-white/[0.08] px-3 py-3">
        <ProductSwitcher />
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Link
            to="/imports"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white px-2 py-1.5 text-[11px] font-medium text-black transition-colors hover:bg-[#E6E6E6]"
          >
            <FileUp size={13} /> Import
          </Link>
          {productBase ? (
            <Link
              to={`${productBase}/analysis`}
              onClick={onClose}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white px-2 py-1.5 text-[11px] font-medium text-black transition-colors hover:bg-[#E6E6E6]"
            >
              <ScanSearch size={13} /> Analyse
            </Link>
          ) : (
            <span className="inline-flex cursor-not-allowed items-center justify-center gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.01] px-2 py-1.5 text-[11px] font-medium text-[#555]">
              <ScanSearch size={13} /> Analyse
            </span>
          )}
        </div>
      </div>

      <SidebarContent>
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((item) => !item.adminOnly || isAdmin)
          if (!visibleItems.length) return null
          return (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {visibleItems.map((item) => {
                  const target = navTarget(item, productBase)
                  if (!target) {
                    return (
                      <SidebarMenuItem key={item.label}>
                        <SidebarMenuButton className="cursor-not-allowed opacity-40">
                          <item.icon size={15} className="text-[#777]" />
                          <span>{item.label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  }
                  const active = navIsActive(item, target, location.pathname, location.hash)
                  return (
                    <SidebarMenuItem key={item.label}>
                      <Link
                        to={item.hash ? `${item.to}${item.hash}` : target}
                        onClick={onClose}
                        aria-current={active ? 'page' : undefined}
                      >
                        <SidebarMenuButton isActive={active}>
                          <item.icon size={15} className={active ? 'text-white' : 'text-[#8A8A8A]'} />
                          <span className="truncate">{item.label}</span>
                        </SidebarMenuButton>
                      </Link>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          )
        })}
        {isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Administration</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <NavLink to="/admin" onClick={onClose}>
                    {({ isActive }) => (
                      <SidebarMenuButton isActive={isActive}>
                        <ShieldCheck size={15} className={isActive ? 'text-white' : 'text-[#8A8A8A]'} />
                        <span className="truncate">Admin Panel</span>
                      </SidebarMenuButton>
                    )}
                  </NavLink>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      {activeProduct?.demoData && (
        <div className="mx-3 mb-2.5 rounded-xl border border-amber-400/20 bg-amber-400/10 px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-200">
            <Sparkles size={12} /> Synthetic demo workspace
          </p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-amber-200/80">
            All records are generated sample data, not real customers.
          </p>
        </div>
      )}

      <SidebarFooter className="border-t border-white/[0.08] p-3">
        <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-[11px] font-semibold text-white ring-1 ring-inset ring-white/[0.10]">
            {initials(user?.fullName)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user?.fullName}</p>
            <p className="truncate text-[10px] text-[#8A8A8A]">{(user?.roles || []).map(titleCase).join(', ')}</p>
          </div>
          <Link to="/settings" onClick={onClose} className="rounded-lg p-1.5 text-[#A3A3A3] transition-colors hover:bg-white/[0.06] hover:text-white" title="Account settings">
            <Settings2 size={15} />
          </Link>
          <button type="button" onClick={handleLogout} className="rounded-lg bg-white p-1.5 text-black transition-colors hover:bg-[#E6E6E6]" title="Sign out">
            <LogOut size={15} />
          </button>
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}

function Topbar() {
  const { isAdmin } = useAuth()
  const { activeProduct } = useProducts()
  const location = useLocation()
  const trail = buildTrail(location.pathname, activeProduct)
  const current = trail[trail.length - 1].label || 'Dashboard'

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-white/[0.08] bg-black/80 px-4 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <SidebarTrigger className="lg:hidden" aria-label="Open menu" />

        <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-xs sm:flex">
          <Link
            to="/dashboard"
            className="rounded p-1 text-[#777] transition-colors hover:bg-white/[0.06] hover:text-white"
            aria-label="Dashboard"
          >
            <LayoutDashboard size={14} />
          </Link>
          {trail.map((item, index) => {
            const isLast = index === trail.length - 1
            return (
              <span key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
                <ChevronRight size={13} className="shrink-0 text-[#444]" />
                {item.to && !isLast ? (
                  <Link
                    to={item.to}
                    className="truncate rounded px-0.5 py-0.5 text-[#777] transition-colors hover:text-white"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <span
                    className={classNames(
                      'truncate px-0.5',
                      isLast ? 'font-semibold text-white' : 'text-[#777]',
                    )}
                  >
                    {item.label}
                  </span>
                )}
              </span>
            )
          })}
        </nav>

        <p className="truncate text-sm font-semibold text-white sm:hidden">{current}</p>
      </div>

      <div className="flex items-center gap-1.5">
        {isAdmin && (
          <Link
            to="/admin"
            className="hidden items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-[#B3B3B3] ring-1 ring-inset ring-white/[0.10] transition-colors hover:bg-white/[0.06] hover:text-white md:inline-flex"
          >
            <ShieldCheck size={13} className="text-[#D4D4D4]" /> Admin
          </Link>
        )}
        <Link
          to="/imports"
          className="hidden items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-black transition-colors hover:bg-[#E5E5E5] xl:inline-flex"
        >
          <FileUp size={13} /> Import data
        </Link>

        <NotificationsMenu />
        <span className="mx-0.5 hidden h-6 w-px bg-white/[0.10] md:block" />
        <UserMenu />
      </div>
    </header>
  )
}

export function AppLayout() {
  const { activeProduct, selectProduct } = useProducts()
  const location = useLocation()

  // Deep links such as /products/3/analytics must activate product 3 in the
  // sidebar so the topbar, switcher and analytics context stay consistent.
  useEffect(() => {
    const match = location.pathname.match(/^\/products\/(\d+)(\/|$)/)
    if (!match) return
    const routeProductId = Number(match[1])
    if (routeProductId !== activeProduct?.id) selectProduct(routeProductId)
  }, [location.pathname, activeProduct?.id, selectProduct])

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <Topbar />
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}

export function ProductGate({ children }) {
  const { activeProduct, products, loading } = useProducts()
  const location = useLocation()

  if (loading) {
    return <div className="py-20 text-center text-sm text-[#8A8A8A]">Loading products...</div>
  }
  if (!activeProduct) {
    if (products.length === 0) {
      return (
        <div className="mx-auto max-w-2xl rounded-2xl border border-white/[0.08] bg-[#0D0D0D] px-8 py-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/[0.06] text-white ring-1 ring-white/[0.12]">
            <Boxes size={26} />
          </div>
          <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8A8A8A]">Workspace setup</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">No product workspace yet</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#A3A3A3]">
            Create a product to start collecting feedback, tracking issues, and viewing analytics in one place.
          </p>
          <Link to="/products" className="mt-7 inline-block">
            <Button className="px-5 py-2.5">
              <Boxes size={16} /> Create a product
            </Button>
          </Link>
        </div>
      )
    }
    return (
      <div className="mx-auto max-w-lg rounded-xl bg-[#0D0D0D] px-6 py-10 text-center ring-1 ring-white/[0.08]">
        <ChevronDown size={26} className="mx-auto text-[#777]" />
        <h2 className="mt-3 text-base font-semibold text-white">Select a product to continue</h2>
        <p className="mt-1 text-sm text-[#8A8A8A]">Use the product switcher in the sidebar.</p>
        <p className="mt-2 text-xs text-[#555]">{location.pathname}</p>
      </div>
    )
  }
  return children
}
