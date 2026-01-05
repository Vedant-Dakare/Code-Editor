import NextAuth from "next-auth"
import authConfig from "./auth.config"
import {PrismaAdapter} from "@auth/prisma-adapter"
import { db } from "./lib/db"
import { getUserById } from "./modules/auth/actions";

export const { handlers, signIn, signOut, auth } = NextAuth({
    session: { strategy: "jwt" },
    callbacks:{
        async signIn({ user, account }) {
            // Deny if missing required auth info
            if (!user || !account) return false;
            // Rely on PrismaAdapter to create User/Account records.
            // Custom DB writes here were causing runtime errors.
            return true;
        },
        async jwt({token}){
            if(!token.sub) return token;

            const existingUser = await getUserById(token.sub);
            if(!existingUser) return token;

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