import { FolderCode } from "lucide-react"
export default function EmptyState() {
  return <section className="rounded-2xl border border-dashed bg-card p-10 text-center sm:p-16">
    <FolderCode className="mx-auto mb-5 size-9 text-primary" />
    <h2 className="text-xl font-semibold tracking-tight">Create your first playground</h2>
    <p className="mt-2 text-sm text-muted-foreground">Choose New playground to start from a framework template.</p>
  </section>
}
