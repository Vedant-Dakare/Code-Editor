import NextAuth from "next-auth"
import authConfig from "./auth.config"
import {PrismaAdapter} from "@auth/prisma-adapter"
import { db } from "./lib/db"


export const { handlers, signIn, signOut, auth } = NextAuth({
    session: { strategy: "jwt" },
    callbacks:{
        async jwt({token}){
            if(!token.sub) return token;

            const existingUser = await db.user.findUnique({ where: { id: token.sub }, select: { name: true, email: true, role: true } });
            if(!existingUser) return null;

            token.name = existingUser.name;
            token.email = existingUser.email;
            token.role = existingUser.role;

            return token
        },
        async session({session, token}) {
            if(token.sub && session.user) {
                session.user.id = token.sub;
            }

            if(token.sub && session.user) {
                session.user.role = token.role
            }

            return session
        }
    },
    secret:process.env.AUTH_SECRET,
    adapter:PrismaAdapter(db),
    ...authConfig
});