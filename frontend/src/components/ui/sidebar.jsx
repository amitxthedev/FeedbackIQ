import * as React from "react"
import { cn } from "@/lib/utils"

const SidebarContext = React.createContext(null)

export function useSidebar() {
  const context = React.useContext(SidebarContext)
  if (!context) throw new Error("useSidebar must be used within a SidebarProvider.")
  return context
}

export function SidebarProvider({ defaultOpen = true, open: openProp, onOpenChange, className, style, children, ...props }) {
  const [openMobile, setOpenMobile] = React.useState(false)
  const [_open, _setOpen] = React.useState(defaultOpen)
  const open = openProp ?? _open
  const setOpen = React.useCallback((value) => {
    const next = typeof value === "function" ? value(open) : value
    if (onOpenChange) onOpenChange(next)
    else _setOpen(next)
  }, [onOpenChange, open])

  const toggleSidebar = React.useCallback(() => {
    return typeof window !== "undefined" && window.innerWidth < 1024 ? setOpenMobile((o) => !o) : setOpen((o) => !o)
  }, [setOpen])

  const state = open ? "expanded" : "collapsed"
  const value = React.useMemo(() => ({ state, open, setOpen, openMobile, setOpenMobile, toggleSidebar }), [state, open, setOpen, openMobile, toggleSidebar])

  return (
    <SidebarContext.Provider value={value}>
      <div style={{ "--sidebar-width": "17rem", "--sidebar-width-icon": "3.5rem", ...style }} className={cn("group/sidebar-wrapper flex min-h-svh w-full bg-black", className)} {...props}>
        {children}
      </div>
    </SidebarContext.Provider>
  )
}

export const Sidebar = React.forwardRef(({ side = "left", className, children, ...props }, ref) => {
  const { openMobile, setOpenMobile, state } = useSidebar()
  return (
    <>
      {openMobile && <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" onClick={() => setOpenMobile(false)} />}
      <aside
        ref={ref}
        data-state={state}
        data-side={side}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-svh w-[--sidebar-width] flex-col border-r border-white/[0.08] bg-[#080808] text-[#D4D4D4] transition-transform duration-200 lg:sticky lg:top-0 lg:z-30 lg:translate-x-0",
          openMobile ? "translate-x-0" : "-translate-x-full",
          className
        )}
        {...props}
      >
        {children}
      </aside>
    </>
  )
})
Sidebar.displayName = "Sidebar"

export const SidebarInset = React.forwardRef(({ className, ...props }, ref) => (
  <main ref={ref} className={cn("min-w-0 flex-1 bg-black", className)} {...props} />
))
SidebarInset.displayName = "SidebarInset"

export const SidebarHeader = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex flex-col gap-2 p-3", className)} {...props} />
))
SidebarHeader.displayName = "SidebarHeader"

export const SidebarFooter = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex flex-col gap-2 p-3", className)} {...props} />
))
SidebarFooter.displayName = "SidebarFooter"

export const SidebarContent = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("scrollbar-none flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2", className)} {...props} />
))
SidebarContent.displayName = "SidebarContent"

export const SidebarGroup = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("relative flex w-full min-w-0 flex-col p-2", className)} {...props} />
))
SidebarGroup.displayName = "SidebarGroup"

export const SidebarGroupLabel = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#777777]", className)} {...props} />
))
SidebarGroupLabel.displayName = "SidebarGroupLabel"

export const SidebarGroupContent = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("w-full text-sm", className)} {...props} />
))
SidebarGroupContent.displayName = "SidebarGroupContent"

export const SidebarMenu = React.forwardRef(({ className, ...props }, ref) => (
  <ul ref={ref} className={cn("flex w-full min-w-0 flex-col gap-1", className)} {...props} />
))
SidebarMenu.displayName = "SidebarMenu"

export const SidebarMenuItem = React.forwardRef(({ className, ...props }, ref) => (
  <li ref={ref} className={cn("group/menu-item relative", className)} {...props} />
))
SidebarMenuItem.displayName = "SidebarMenuItem"

export const SidebarMenuButton = React.forwardRef(({ isActive = false, className, children, ...props }, ref) => {
  const Comp = "div"
  return (
    <Comp
      ref={ref}
      data-active={isActive}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] transition-all duration-150 outline-none cursor-pointer",
        isActive ? "bg-white/[0.10] text-white shadow-sm" : "text-[#A3A3A3] hover:bg-white/[0.05] hover:text-white",
        className
      )}
      {...props}
    >
      {children}
    </Comp>
  )
})
SidebarMenuButton.displayName = "SidebarMenuButton"

export const SidebarTrigger = React.forwardRef(({ className, onClick, ...props }, ref) => {
  const { toggleSidebar } = useSidebar()
  return (
    <button ref={ref} type="button" className={cn("inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white text-black hover:bg-[#E6E6E6]", className)} onClick={(e) => { onClick?.(e); toggleSidebar(); }} {...props}>
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/></svg>
      <span className="sr-only">Toggle Sidebar</span>
    </button>
  )
})
SidebarTrigger.displayName = "SidebarTrigger"

export const SidebarRail = React.forwardRef(({ className, ...props }, ref) => (
  <button ref={ref} className={cn("absolute inset-y-0 right-0 hidden w-2 lg:block", className)} {...props} />
))
SidebarRail.displayName = "SidebarRail"
