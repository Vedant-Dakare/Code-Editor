"use client"
import { useSyncExternalStore } from "react"
import { useTheme } from "next-themes"
import { Moon, Sun } from "lucide-react"

const subscribe = () => () => {}
const onClient = () => true
const onServer = () => false

export function ThemeToggle() {
  const {resolvedTheme, setTheme} = useTheme()
  const mounted = useSyncExternalStore(subscribe, onClient, onServer)
  const dark = mounted && resolvedTheme === "dark"
  return <button type="button" role="switch" aria-checked={dark} aria-label="Dark mode"
    title={dark ? "Switch to light mode" : "Switch to dark mode"}
    className="appearance-switch" onClick={() => setTheme(dark ? "light" : "dark")}>
    <span className="appearance-track" aria-hidden="true"><Sun size={15}/><Moon size={15}/></span>
  </button>
}
