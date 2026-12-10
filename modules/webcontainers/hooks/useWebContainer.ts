import { useState, useEffect, useCallback, useRef } from "react";
import { WebContainer } from "@webcontainer/api";
import { TemplateFolder } from "@/modules/playground/lib/path-to-json";


interface UseWebContainerProps {
    templateData: TemplateFolder | null
}

interface UseWebContainerReturn {
    serverUrl: string | null;
    isLoading: boolean;
    error: string | null;
    instance : WebContainer | null;
    writeFileSync: (path:string, content: string) => Promise<void>;
    destroy : () => void;
}

export const useWebContainer = ({templateData} : UseWebContainerProps) : UseWebContainerReturn => {
    const [serverUrl, setServerUrl] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [instance, setInstance] = useState<WebContainer | null>(null);
    // Ref mirror of the instance — the state value captured in the
    // effect cleanup is always stale (null on first render), so the
    // old cleanup never tore the container down.
    const instanceRef = useRef<WebContainer | null>(null);

    // templateData is intentionally NOT a dependency: booting the
    // runtime does not need any files (mounting happens in
    // WebContainerPreview). Re-booting when files change would wipe
    // node_modules and restart the install on every save.
    void templateData;

    useEffect(() => {
        let cancelled = false;

        async function initializeWebContainer() {
            try {
                // Reuse an already-booted instance (e.g. Fast Refresh remount).
                if (instanceRef.current) {
                    if (!cancelled) {
                        setInstance(instanceRef.current);
                        setIsLoading(false);
                    }
                    return;
                }

                const webcontainerInstance = await WebContainer.boot();

                if (cancelled) {
                    // permanently destroys the active WebContainer instance and frees up its underlying browser resources.
                    await webcontainerInstance.teardown();
                    return;
                }
                instanceRef.current = webcontainerInstance;
                setInstance(webcontainerInstance);
                setIsLoading(false);

            } catch (error) {
                console.error("Error initializing WebContainer:", error);
                if (!cancelled) {
                    setError(
                        error instanceof Error ? error.message : "Failed to initialize WebContainer"
                    );
                    setIsLoading(false);
                }

            }
        }

        initializeWebContainer();

        return () => {
            cancelled = true;
            if (instanceRef.current) {
                void instanceRef.current.teardown();
                instanceRef.current = null;
            }
        }

    }, [])


    const writeFileSync = useCallback(async (path:string , content: string): Promise<void> => {
        const wc = instanceRef.current ?? instance;
        if(!wc) {
            throw new Error("WebContainer instance is not initialized");
        }

        try {
            const pathParts = path.split("/")
            const folderPath = pathParts.slice(0,-1).join("/");

            if(folderPath) {
                await wc.fs.mkdir(folderPath, { recursive: true });
            }

            await wc.fs.writeFile(path, content);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : "Failed to write file to WebContainer";
            console.error(`Failed to write path at ${path}`,error);
            throw new Error(`Failed to write path at ${path}: ${errorMessage}`);
        }
    },[instance]);


    const destroy = useCallback(() => {
        if(instanceRef.current) {
            void instanceRef.current.teardown();
            instanceRef.current = null;
            setInstance(null);
            setServerUrl(null);
        }
    }, []);

    return {
        serverUrl,
        isLoading,
        error,
        instance,
        writeFileSync,
        destroy
    }

}
