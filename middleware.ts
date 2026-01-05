import NextAuth from "next-auth";
import {
    DEFAULT_LOGIN_REDIRECT,
    apiAuthPrefix,
    publicRoutes,
    protectedRoutes,
    authRoutes
} from "@/route"
import authConfig from "./auth.config";

const {auth} = NextAuth(authConfig)

export default auth ((req) => {
    const {nextUrl} = req;
    const isLoggIn = !!req.auth

    const isApiAuthRoute = nextUrl.pathname.startsWith(apiAuthPrefix)
    const isPublicRoute = publicRoutes.includes(nextUrl.pathname) 
    const isProtectedRoute = protectedRoutes.includes(nextUrl.pathname)
    const isAuthRoute = authRoutes.includes(nextUrl.pathname)

    if(isApiAuthRoute) {
        return null
    }

    if (isAuthRoute) {
        if (isLoggIn) {
            return Response.redirect(new URL(DEFAULT_LOGIN_REDIRECT, nextUrl));
        }
        return null;
    }

    // Redirect to sign in only when visiting a protected route without auth
    if (isProtectedRoute && !isLoggIn) {
        return Response.redirect(new URL("/auth/sign-in", nextUrl));
    }

    // Allow public and non-protected routes to pass through
    return null;
})


export const config = {
    matcher : ["/((?!.+\\.[\\w]+$|_next).*)","/","/(api|trpc)(.*)"],
};