import Link from "next/link"
import Image from "next/image"
import { ArrowDown, ArrowUpRight, Braces, PanelsTopLeft, Terminal } from "lucide-react"

const frameworks = [["React","react.svg"],["Next.js","nextjs-icon.svg"],["Vue","vuejs-icon.svg"],["Angular","angular-2.svg"],["Express","expressjs-icon.svg"],["Hono","hono.svg"]]
const tools = [
  { Icon: Braces, title: "Code editor", detail: "Navigate your file tree, edit across tabs, and save your changes." },
  { Icon: Terminal, title: "Browser terminal", detail: "Run your project with a terminal connected to its runtime." },
  { Icon: PanelsTopLeft, title: "Live preview", detail: "Keep your running application beside the code that powers it." },
]

export default function Home() {
  return <>
    <section className="workstation-hero" aria-labelledby="landing-title">
      <Image src="/studio-workstation.webp" alt="" fill preload sizes="100vw" className="workstation-image" />
      <div className="studio-width workstation-inner">
        <div className="hero-copy">
          <p className="spec-label"><span className="signal" /> Browser-based IDE</p>
          <h1 id="landing-title">A coding studio<br /><em>in one tab.</em></h1>
          <p className="hero-description">Go from a blank file to a running app with a code editor, terminal, and live preview in your browser.</p>
          <div className="hero-actions">
            <Link className="studio-cta" href="/dashboard">Open workspace <ArrowUpRight size={18}/></Link>
            <a className="hero-link" href="#templates">Explore frameworks <ArrowDown size={15}/></a>
          </div>
        </div>
      </div>
    </section>
    <div className="studio-width">
      <section id="templates" className="framework-section" aria-labelledby="templates-heading">
        <h2 id="templates-heading" className="spec-label">Framework templates</h2>
        <ul>{frameworks.map(([name,src]) => <li key={name}><span><Image src={"/"+src} alt="" width={22} height={22}/></span>{name}</li>)}</ul>
      </section>
      <section id="tools" className="workbench-tools" aria-labelledby="tools-heading">
        <h2 id="tools-heading">Inside the<br /><em>workspace.</em></h2>
        <div>{tools.map(({Icon,title,detail}) => <article key={title}><Icon aria-hidden="true" size={22}/><div><h3>{title}</h3><p>{detail}</p></div></article>)}</div>
      </section>
    </div>
  </>
}
