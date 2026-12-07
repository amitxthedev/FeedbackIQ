import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority"
import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-[#FFFFFF] text-[#111111] shadow hover:bg-[#E5E5E5]",
        destructive: "bg-red-600 text-white shadow-sm hover:bg-red-700",
        outline: "border border-white/20 bg-transparent text-[#F5F5F5] shadow-sm hover:bg-white/10 hover:text-white",
        secondary: "bg-[#F1F1F1] text-[#171717] shadow-sm hover:bg-[#E5E5E5]",
        ghost: "text-[#F5F5F5] hover:bg-white/10 hover:text-white",
        link: "text-[#F5F5F5] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const Button = React.forwardRef(({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
  const Comp = asChild ? Slot : "button"
  return (
    <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} disabled={disabled || loading} {...props}>
      {loading ? <><Loader2 className="animate-spin" />{children}</> : children}
    </Comp>
  )
})
Button.displayName = "Button"

export { Button, buttonVariants }
