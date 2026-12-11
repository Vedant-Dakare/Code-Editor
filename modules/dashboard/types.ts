export interface User {
    name: string | null
    email: string
    image: string | null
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