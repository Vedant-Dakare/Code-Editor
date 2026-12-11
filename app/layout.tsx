import type { Metadata } from "next";

import "./globals.css";
import { SessionProvider } from "next-auth/react";
import { auth } from "@/auth";
import { ThemeProvider } from "@/components/providers/theme-providers";
import { Toaster } from "@/components/ui/sonner";

export const metadata: Metadata = {
  title: "VibeCode Studio",
  description: "Private browser workspaces with live previews.",
};

// Ensure cookies/session can be read in server component
export const dynamic = "force-dynamic";
// Use Node.js runtime to be compatible with Prisma if needed by auth helpers
export const runtime = "nodejs";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();

  return (

    <SessionProvider session={session}>

      <html lang="en" suppressHydrationWarning>
        <body
          className="antialiased"
        >
           <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
          >
            <div className="flex flex-col min-h-screen">
              <Toaster/>
              <div className="flex-1">
                   {children}
              </div>
            </div>
          </ThemeProvider>
        </body>
      </html>
    </SessionProvider>
  );
}
