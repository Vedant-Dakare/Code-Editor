"use client"

import { useState } from "react"
import dynamic from "next/dynamic"
import { LoaderCircle, MessageSquare, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"

const AIChatSidePanel = dynamic(() => import("@/modules/ai-chat/components/ai-chat-sidebar").then(module => module.AIChatSidePanel), {ssr: false})

export default function ToggleAI({isEnabled, onToggle, suggestionLoading}: {
  isEnabled: boolean
  onToggle: (enabled: boolean) => void
  suggestionLoading: boolean
}) {
  const [mounted, setMounted] = useState(false)
  const [open, setOpen] = useState(false)
  return <>
    <Button size="sm" variant="outline" aria-label="Inline suggestions" aria-pressed={isEnabled}
      title="Toggle inline suggestions. Press Tab to accept a suggestion." onClick={() => onToggle(!isEnabled)}>
      {suggestionLoading ? <LoaderCircle className="animate-spin"/> : <Sparkles/>}
      <span>Inline {isEnabled ? "on" : "off"}</span>
    </Button>
    <Button size="sm" onClick={() => {setMounted(true); setOpen(true)}}><MessageSquare/> Chat</Button>
    {mounted && <AIChatSidePanel isOpen={open} onClose={() => setOpen(false)}/>}
  </>
}
