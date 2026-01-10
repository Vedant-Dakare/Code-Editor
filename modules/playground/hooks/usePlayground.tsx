import { useState,useEffect, useCallback } from "react";
import {toast} from "sonner";
import type { TemplateFolder } from "../lib/path-to-json";
import { getPlaygroundById } from "../actions";

interface PlaygroundData{
    id: string;
    name?: string;
    [key: string]: any;
}

interface usePlaygroundReturn {
    playgroundData: PlaygroundData | null;
    templateData: TemplateFolder | null;
    isLoding: boolean;
    error: string | null;
    loadPlayground: () => Promise<void>;
    saveTemplateData: (data: TemplateFolder) => Promise<void>;
}

export const usePlayground = (id: string) : usePlaygroundReturn=> {
    const [playground, setPlayground] = useState<PlaygroundData | null>(null);
    const [templateData, setTemplateData] = useState<TemplateFolder | null>(null);
    const [isLoding, setIsLoding] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const loadPlayground = useCallback(async () => {
        if(!id) return;
        try {
            setIsLoding(true);
            setError(null);
            const data = await getPlaygroundById(id);
            // @ts-ignore
            setPlaygroundData(data)
        } catch (error) {
            
        }
    },[id])
}

