export interface User {
    id: string
    name: string | null
    email: string
    image: string | null
    role: string
    createdAt: Date
    updatedAt: Date
}

export interface Project {
    id: string
    title: string
    template: string
    userId: string
    createdAt: Date
    updatedAt: Date
    description: string | null
    user: User
    starmark?: { isMarked: boolean }[]
}