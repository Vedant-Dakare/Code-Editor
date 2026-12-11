import { Footer } from "@/modules/home/footer"
import { Header } from "@/modules/home/header"
export default function HomeLayout({children}: {children: React.ReactNode}) {
  return <><Header /><main>{children}</main><Footer /></>
}
