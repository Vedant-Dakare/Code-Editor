"use client"
import { Group, Panel, Separator } from "react-resizable-panels"
import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"

export function ResizablePanelGroup({ direction, ...props }: ComponentProps<typeof Group> & {direction: "horizontal" | "vertical"}) {
  return <Group {...props} orientation={direction} data-slot="resizable-panel-group"/>
}
export function ResizablePanel({defaultSize, ...props}: ComponentProps<typeof Panel>) {
  return <Panel {...props} defaultSize={typeof defaultSize === "number" ? defaultSize + "%" : defaultSize} data-slot="resizable-panel"/>
}
export function ResizableHandle({className, ...props}: ComponentProps<typeof Separator>) {
  return <Separator {...props} aria-label="Resize editor and preview" className={cn("bg-border hover:bg-primary focus-visible:bg-primary aria-[orientation=vertical]:w-1 aria-[orientation=horizontal]:h-1",className)}/>
}
