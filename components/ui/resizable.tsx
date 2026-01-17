"use client"

import { GripVertical } from "lucide-react"
import { cn } from "@/lib/utils"

// Fallback lightweight resizable wrappers (no external dependency)
// Keeps API stable while avoiding runtime/type issues.

function ResizablePanelGroup({ className, ...props }: any) {
  return (
    <div
      data-slot="resizable-panel-group"
      className={cn(
        "flex h-full w-full data-[panel-group-direction=vertical]:flex-col",
        className
      )}
      {...props}
    />
  )
}

function ResizablePanel({ className, ...props }: any) {
  return (
    <div
      data-slot="resizable-panel"
      className={cn("flex-1 min-w-0 min-h-0", className)}
      {...props}
    />
  )
}

function ResizableHandle({ withHandle, className, ...props }: any) {
  return (
    <div
      data-slot="resizable-handle"
      className={cn(
        "bg-border relative flex w-px items-center justify-center data-[panel-group-direction=vertical]:h-px data-[panel-group-direction=vertical]:w-full",
        className
      )}
      {...props}
    >
      {withHandle && (
        <div className="z-10 flex h-4 w-3 items-center justify-center rounded-xs border bg-border">
          <GripVertical className="h-2.5 w-2.5" />
        </div>
      )}
    </div>
  )
}

export { ResizablePanelGroup, ResizablePanel, ResizableHandle }
