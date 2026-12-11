import { deleteProjectById, duplicateProjectById, editProjectById, getWorkspacePage } from '@/modules/dashboard/actions'
import AddNewButton from '@/modules/dashboard/components/add-new'

import EmptyState from '@/modules/dashboard/components/empty-state'
import ProjectTable from '@/modules/dashboard/components/project-table'
import Link from 'next/link'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

const Page = async ({searchParams}: {searchParams: Promise<{page?: string, q?: string}>}) => {
    const params = await searchParams
    const query = typeof params.q === "string" ? params.q.trim().slice(0,160) : ""
    const {projects: playground, page, pages, count} = await getWorkspacePage(Number(params.page), query)
    const pageUrl = (number: number) => "/dashboard?" + new URLSearchParams({q: query, page: String(number)})

    return (
        <div className="workspace-page mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
            <header className="workspace-banner mb-7 flex flex-wrap items-end justify-between gap-5">
              <div><p className="spec-label mb-3">VibeCode Studio</p><h1 className="studio-heading">Your workspace</h1>
              <p className="mt-2 text-[#b6cec1]">{count} {query ? "matching" : "saved"} playground{count === 1 ? "" : "s"}</p></div>
              <AddNewButton />
            </header>
            <form action="/dashboard" role="search" className="mb-5 flex flex-wrap items-center gap-2">
              <Input aria-label="Search playgrounds by title" name="q" defaultValue={query} maxLength={160} placeholder="Search by project title" className="max-w-sm bg-card"/>
              <Button variant="outline" type="submit">Search</Button>
              {query && <Link href="/dashboard" className="text-sm underline">Clear</Link>}
            </form>
            <div className="min-w-0">
                {
                    playground && playground.length === 0 ? (
                        query ? <p role="status" className="rounded-xl border bg-card p-8 text-muted-foreground">No playgrounds match your search.</p> : <EmptyState />
                    ) : (
                        <ProjectTable
                            projects={playground || []}
                            onDeleteProject={deleteProjectById}
                            onUpdateProject={editProjectById}
                            onDuplicateProject={duplicateProjectById}
                        />

                    )
                }
            </div>

            {pages > 1 && <nav aria-label="Project pages" className="mt-5 flex items-center gap-4 text-sm">
              {page > 1 && <Link className="underline" href={pageUrl(page - 1)}>Previous</Link>}
              <span>Page {page} of {pages}</span>
              {page < pages && <Link className="underline" href={pageUrl(page + 1)}>Next</Link>}
            </nav>}
        </div>
    )
}

export default Page