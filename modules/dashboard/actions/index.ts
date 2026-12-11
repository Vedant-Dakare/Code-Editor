"use server"

import { cache } from "react"
import { z } from "zod"
import { revalidatePath } from "next/cache"
import { currentUser } from "@/modules/auth/actions"
import { db } from "@/lib/db"

const metadata = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(4000).optional(),
})

async function ownerId() {
  const id = (await currentUser())?.id
  if (!id) throw new Error("Sign in to access your workspace")
  return id
}

const listForRequest = cache(async () => {
  const userId = await ownerId()
  return db.playground.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: {
      user: { select: { name: true, image: true, email: true } },
      starmark: { where: { userId }, select: { isMarked: true } },
    },
  })
})

export async function getAllPlaygroundForUser() {
  return listForRequest()
}

export async function getWorkspacePage(number: number, search: string) {
  const userId = await ownerId()
  const query = z.string().max(160).parse(search).trim()
  const where = {userId, ...(query && {title: {contains: query, mode: "insensitive" as const}})}
  const count = await db.playground.count({where})
  const pages = Math.max(1, Math.ceil(count / 20))
  const page = Math.min(pages, Math.max(1, Number.isSafeInteger(number) ? number : 1))
  const projects = await db.playground.findMany({
    where, skip: (page - 1) * 20, take: 20, orderBy: [{updatedAt: "desc"}, {id: "asc"}],
    include: {user: {select: {name: true, email: true, image: true}}, starmark: {where: {userId}, select: {isMarked: true}}},
  })
  return {projects, page, pages, count}
}

export async function getSidebarProjects() {
  const userId = await ownerId()
  const select = {id: true, title: true, template: true, starmark: {where: {userId}, select: {isMarked: true}}}
  const [recent, favorites] = await Promise.all([
    db.playground.findMany({where: {userId}, select, take: 12, orderBy: {updatedAt: "desc"}}),
    db.playground.findMany({where: {userId, starmark: {some: {userId, isMarked: true}}}, select, orderBy: {title: "asc"}}),
  ])
  return Array.from(new Map([...recent, ...favorites].map(p => [p.id, p])).values())
}

const projectInput = metadata.extend({
  template: z.enum(["REACT","NEXTJS","EXPRESS","HONO","VUE","ANGULAR"]),
})

export async function createPlayground(input: z.infer<typeof projectInput>) {
  const data = projectInput.parse(input)
  const project = await db.playground.create({ data: { ...data, userId: await ownerId() } })
  revalidatePath("/dashboard")
  return project
}

export async function deleteProjectById(id: string) {
  await db.playground.delete({ where: { id, userId: await ownerId() } })
  revalidatePath("/dashboard")
}

export async function editProjectById(id: string, input: z.infer<typeof metadata>) {
  await db.playground.update({ where: { id, userId: await ownerId() }, data: metadata.parse(input) })
  revalidatePath("/dashboard")
}

export async function duplicateProjectById(id: string) {
  const userId = await ownerId()
  const original = await db.playground.findUniqueOrThrow({ where: { id, userId }, include: { templateFile: true } })
  const copy = await db.playground.create({
    data: {
      userId, title: original.title + " (Copy)", description: original.description, template: original.template,
      ...(original.templateFile && { templateFile: { create: { content: original.templateFile.content! } } }),
    },
  })
  revalidatePath("/dashboard")
  return copy
}

export async function toggleStarMarked(playgroundId: string, isChecked: boolean) {
  const userId = await ownerId()
  await db.playground.findUniqueOrThrow({ where: { id: playgroundId, userId }, select: { id: true } })
  if (z.boolean().parse(isChecked)) {
    await db.starMark.upsert({
      where: { userId_playgroundId: { userId, playgroundId } },
      update: { isMarked: true }, create: { userId, playgroundId, isMarked: true },
    })
  } else {
    await db.starMark.deleteMany({ where: { userId, playgroundId } })
  }
  revalidatePath("/dashboard")
  return {success: true, error: null, isMarked: isChecked}
}
