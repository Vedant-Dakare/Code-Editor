import { SidebarProvider } from "@/components/ui/sidebar";
import { getAllPlaygroundForUser } from "@/modules/dashboard/actions";
import { DashboardSidebar } from "@/modules/dashboard/components/dashborad-sidebar";

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {

    const playGroundData = await getAllPlaygroundForUser();

    const technologyIconMap: Record<string,string> = {
        REACT: "zap",
        NEXTJS: "LightBulb",
        EXPRESS: "Database",
        VUE: "compass",
        HONO: "FlameIcon",
        ANGULAR: "Terminal"
    }

    const formattedPlaygoundData = playGroundData?.map((item) => ({
        id:item.id,
        name: item.title,
        // todo: star
        starred: false,
        icon: technologyIconMap[item.template] || "CodeIcon",
    }))

    return (
        <SidebarProvider>
                <div className="flex min-h-screen w-full overflow-x-hidden">    
                    {/*DashBoard Content*/}
                    {/*@ts-ignore */}
                    <DashboardSidebar initialPlaygroundData={formattedPlaygoundData}/>
                    <main className="flex-1">
                        {children}
                    </main>
                </div>
        </SidebarProvider>
    )
}   