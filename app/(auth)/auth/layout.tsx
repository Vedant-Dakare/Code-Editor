import Image from "next/image"
import { Brand } from "@/modules/home/brand"

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className="auth-shell">
    <div className="auth-panel"><Brand /><div className="auth-form">{children}</div></div>
    <aside aria-label="Studio illustration" className="auth-art">
      <Image src="/studio-stack.webp" width={1020} height={855} sizes="55vw" alt="" />
      <span className="spec-label">FIG. 01 / Studio architecture</span>
    </aside>
  </main>
}
