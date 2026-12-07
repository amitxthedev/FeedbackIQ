import { cn } from "@/lib/utils"

export function SectionFade({ className, position = "bottom", height = "h-40 sm:h-56" }) {
  const isTop = position === "top"
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-x-0 z-10",
        isTop ? "top-0 bg-gradient-to-b" : "bottom-0 bg-gradient-to-t",
        "from-black via-black/85 to-transparent",
        height,
        className
      )}
    />
  )
}
