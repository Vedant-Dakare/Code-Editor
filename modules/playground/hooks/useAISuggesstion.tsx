import { editor } from 'monaco-editor';
import {useState, useCallback} from 'react';

interface AISuggestion {
    suggestion: string | null;
    isLoading: boolean;
    position: {line: number; column: number} | null;
    decorations: string[];
    isEnabled: boolean;
}

interface UseAISuggestionReturn extends AISuggestion {
    toggleEnabled: () => void;
    fetchSuggestion: (type : string , editor: any) => Promise<void>;
    accepttSuggestion: (editor: any, monaco : any) => void;
    rejectSuggestion: (editor : any) => void;
    clearSuggestion: (editor : any) => void;
}

export const useAISuggestions = (): UseAISuggestionReturn => {
    const [state, setState] = useState<AISuggestion>({
        suggestion: null,
        isLoading: false,
        position: null,
        decorations: [],
        isEnabled: true,
    });

    const toggleEnabled = useCallback(() => {
        setState((prev) => ({...prev, isEnabled:!prev.isEnabled}));
    },[])

    const fetchSuggestion = useCallback(async(type:string, editor:any) => {
        setState((currentState) => {
            if (!currentState.isEnabled) {
                return currentState;
            }
            if(!editor) {
                return currentState;
            }

            const model = editor.getModel();
            const cursorPosition = editor.getPosition();
            const languageId = model?.getLanguageId?.();
            const fileUri = model?.uri?.path || model?.uri?.toString?.();

            if(!model || !cursorPosition) {
                return currentState;
            }

            const newState = {...currentState, isLoading: true};

            (async() =>{
                try {
                    const payload = {
                        fileContent: model.getValue(),
                        cursorLine: cursorPosition.lineNumber-1,
                        cursorColumn: cursorPosition.column-1,
                        suggestionType: type,
                        languageId,
                        fileName: fileUri,
                    }

                    const response = await fetch('/api/code-completion' , {
                        method: 'POST',
                        headers : {"Content-Type": "application/json"},
                        body: JSON.stringify(payload),
                    })

                    if(!response.ok) {
                        throw new Error(`Api error: ${response.status}`);
                    }

                    const data = await response.json();

                    if(data.suggestion) {
                        const suggestionText = data.suggestion.trim();

                        // Ignore placeholder/fallback suggestions from backend
                        const isPlaceholder = suggestionText.startsWith("// AI suggestion unavailable") || suggestionText.length === 0

                        if (isPlaceholder) {
                            setState((prev) => ({...prev, isLoading: false}))
                        } else {
                            setState((prev) => ({
                                ...prev,
                                suggestion: suggestionText,
                                position: {
                                    line:cursorPosition.lineNumber,
                                    column: cursorPosition.column,
                                },
                                isLoading: false,
                            }))
                        }
                    }
                    else {
                        console.warn('No suggestion received from API');
                        setState((prev) => ({...prev, isLoading: false}));
                    }
                } catch (error) {
                    console.error('Error fetching AI suggestion:', error);
                    setState((prev) => ({...prev, isLoading: false}));
                }
            })();
            return newState;
        })
    },[])

    const accepttSuggestion = useCallback((editor: any, monaco: any) => {
        // Suggestion insertion is handled in PlaygroundEditor; here we just clear state/decorations
        setState((currentState) => {
            if(editor && currentState.decorations.length > 0) {
                editor.deltaDecorations(currentState.decorations, []);
            }
            return {
                ...currentState,
                suggestion: null,
                position: null,
                decorations: [],
            };
        });
    }, [])

    const rejectSuggestion = useCallback((editor : any) => {
        setState((currentState) => {
            if(editor && currentState.decorations.length > 0) {
                    editor.deltaDecorations(currentState.decorations, []);
                }

                return {
                    ...currentState,
                    suggestion: null,
                    position: null,
                    decorations:[],

                }
        })
    },[])

    const clearSuggestion = useCallback((editor: any) => {
        setState((currentState) => {
            if(editor && currentState.decorations.length > 0) {
                    editor.deltaDecorations(currentState.decorations, []);
                }

                return {
                    ...currentState,
                    suggestion: null,
                    position: null,
                    decorations:[],

                }
        })
    },[])

    return {
        ...state,
        toggleEnabled,
        fetchSuggestion,
        accepttSuggestion,
        rejectSuggestion,
        clearSuggestion,
    }
}