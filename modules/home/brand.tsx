import Link from "next/link"
import { SquareTerminal } from "lucide-react"

export function Brand() {
  return <Link href="/" aria-label="VibeCode Studio home" className="studio-brand">
    <SquareTerminal size={25} aria-hidden="true" /><span>VibeCode <small>Studio</small></span>
  </Link>
}
