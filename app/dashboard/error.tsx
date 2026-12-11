"use client"
import {Button} from "@/components/ui/button"
export default function WorkspaceError({reset}: {reset: () => void}) {
  return <section role="alert" className="mx-auto max-w-md px-6 py-20">
    <h1 className="text-2xl font-semibold">Workspace unavailable</h1>
    <p className="my-4 text-muted-foreground">Your projects could not be loaded. Check your connection and try again.</p>
    <Button onClick={reset}>Try again</Button>
  </section>
}
