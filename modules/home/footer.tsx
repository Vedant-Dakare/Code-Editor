import Link from "next/link"
import { ArrowUp, ArrowUpRight } from "lucide-react"
import { Brand } from "./brand"

export function Footer() {
  return <footer className="landing-footer">
    <div className="studio-width">
      <div className="footer-invitation">
        <h2>Start your next <em>playground.</em></h2>
        <Link className="studio-cta" href="/dashboard">Open workspace <ArrowUpRight size={18} aria-hidden="true" /></Link>
      </div>
      <div className="footer-base">
        <Brand />
        <span>© {new Date().getFullYear()} VibeCode Studio</span>
        <a href="#page-top">Back to top <ArrowUp size={15} aria-hidden="true" /></a>
      </div>
    </div>
  </footer>
}
