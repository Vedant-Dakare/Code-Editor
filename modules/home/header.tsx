import { Brand } from "./brand"
import UserButton from "../auth/compontents/user-button"
import { ThemeToggle } from "@/components/ui/theme-toogle"

export function Header() {
  return <header id="page-top" className="studio-nav landing-nav">
    <nav aria-label="Main navigation" className="studio-width landing-nav-inner">
      <Brand />
      <div className="landing-nav-links">
        <a href="#templates">Frameworks</a>
        <a href="#tools">Workspace tools</a>
      </div>
      <div className="landing-nav-controls"><ThemeToggle /><UserButton /></div>
    </nav>
  </header>
}
