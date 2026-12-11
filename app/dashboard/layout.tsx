import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { getSidebarProjects } from "@/modules/dashboard/actions";
import { DashboardSidebar } from "@/modules/dashboard/components/dashborad-sidebar";

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {

    const playGroundData = await getSidebarProjects();

    const technologyIconMap: Record<string,string> = {
        REACT: "Zap",
        NEXTJS: "Lightbulb",
        EXPRESS: "Database",
        VUE: "Compass",
        HONO: "FlameIcon",
        ANGULAR: "Terminal",
    };

    const formattedPlaygoundData = (playGroundData ?? []).map((item) => ({
        id:item.id,
        name: item.title,
        // todo: star
        starred: item.starmark?.[0]?.isMarked || false,
        icon: technologyIconMap[item.template] || "Code2",
    }))

    return (
        <SidebarProvider>
                <div className="flex min-h-screen w-full overflow-x-hidden">    
                    {/*DashBoard Content*/}

                    <DashboardSidebar initialPlaygroundData={formattedPlaygoundData}/>
                    <main className="min-w-0 flex-1"><SidebarTrigger className="ml-4 mt-3 md:hidden" />
                        {children}
                    </main>
                </div>
        </SidebarProvider>
    )
}   