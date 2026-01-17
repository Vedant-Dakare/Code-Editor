import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import type { TemplateFolder } from "../lib/path-to-json";
import { getPlaygroundById, SaveUpdatedCode } from "../actions";

interface PlaygroundData {
    id: string;
    title?: string;
    [key: string]: any;
}

interface UsePlaygroundReturn {
    playgroundData: PlaygroundData | null;
    templateData: TemplateFolder | null;
    isLoading: boolean;
    error: string | null;
    loadPlayground: () => Promise<void>;
    saveTemplateData: (data: TemplateFolder) => Promise<void>;
}

export const usePlayground = (id: string): UsePlaygroundReturn => {
    const [playgroundData, setPlayground] = useState<PlaygroundData | null>(null);
    const [templateData, setTemplateData] = useState<TemplateFolder | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    // Load playground (memoized)
    const loadPlayground = useCallback(async () => {
        if (!id) return;

        try {
            setIsLoading(true);
            setError(null);

            const data = await getPlaygroundById(id);
            setPlayground(data ? ({ id, ...(data as any) } as PlaygroundData) : null);

            const rawContent = data?.templateFile?.content;

            // If template already saved in DB
            if (typeof rawContent === "string") {
                const parsedContent = JSON.parse(rawContent);
                setTemplateData(parsedContent);
                toast.success("Playground loaded successfully");
                return;
            }

            // Otherwise fetch template from API
            const res = await fetch(`/api/template/${id}`);
            if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);

            const templateRes = await res.json();

            if (templateRes.templateJson && Array.isArray(templateRes.templateJson)) {
                setTemplateData({
                    folderName: "Root",
                    items: templateRes.templateJson,
                });
            } else {
                setTemplateData(
                    templateRes.templateJson || {
                        folderName: "Root",
                        items: [],
                    }
                );
            }

            toast.success("Playground loaded successfully");
        } catch (err) {
            console.error("loadPlayground error:", err);
            setError((err as Error).message);
            toast.error("Failed to load playground");
        } finally {
            setIsLoading(false);
        }
    }, [id]);

    // Save template (memoized)
    const saveTemplateData = useCallback(
        async (data: TemplateFolder) => {
            try {
                await SaveUpdatedCode(id, data);
                setTemplateData(data);
                toast.success("Template saved successfully");
            } catch (err) {
                console.error("saveTemplateData error:", err);
                toast.error("Failed to save template");
                throw err;
            }
        },
        [id]
    );

    // Load on mount or when id changes
    useEffect(() => {
        loadPlayground();
    }, [loadPlayground]);

    return {
        playgroundData,
        templateData,
        isLoading,
        error,
        loadPlayground,
        saveTemplateData,
    };
};
