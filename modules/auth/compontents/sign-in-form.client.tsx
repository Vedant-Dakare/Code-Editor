 "use client"

import { useState } from "react"
import { signIn } from "next-auth/react"
import { Chrome, Github, LoaderCircle } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function SignInFormClient() {
  const [pending, setPending] = useState("")
  const [error, setError] = useState("")
  async function login(provider: string) {
    setPending(provider)
    setError("")
    try { await signIn(provider, {redirectTo: "/dashboard"}) }
    catch { setError("Sign-in could not start. Try again."); setPending("") }
  }
  return <section className="w-full max-w-md">
    <p className="spec-label mb-5">Private workspace</p>
    <h1 className="studio-heading">Sign in to VibeCode</h1>
    <p className="mb-7 mt-2 text-muted-foreground">Choose a provider to open your playgrounds.</p>
    {[{id:"github", name:"GitHub", Icon:Github}, {id:"google", name:"Google", Icon:Chrome}].map(({id,name,Icon}) =>
      <Button key={id} variant="outline" disabled={!!pending} onClick={() => login(id)} className="mb-3 h-12 w-full justify-start gap-4 bg-card px-5">
        {pending === id ? <LoaderCircle size={18} className="animate-spin"/> : <Icon size={18}/>} {pending === id ? "Connecting…" : "Continue with " + name}
      </Button>)}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>
}
