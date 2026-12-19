"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  AIProviderName,
  AIStatusResponse,
  apiFetch,
  BACKEND_AWAKE_EVENT,
  getStoredAIProvider,
  setStoredAIProvider,
} from "@/lib/api";

interface AIProviderContextValue {
  provider: AIProviderName;
  setProvider: (next: AIProviderName) => void;
  status: AIStatusResponse | null;
  loadingStatus: boolean;
  refreshStatus: () => Promise<void>;
}

const AIProviderContext = createContext<AIProviderContextValue | undefined>(
  undefined
);

export function AIProviderProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [provider, setProviderState] = useState<AIProviderName>("gemini");
  const [status, setStatus] = useState<AIStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const data = await apiFetch<AIStatusResponse>("/api/ai/status");
      setStatus(data);
    } catch {
      setStatus(null);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const loadInitial = async () => {
      const stored = getStoredAIProvider();
      if (active) setProviderState(stored);
      try {
        const data = await apiFetch<AIStatusResponse>("/api/ai/status");
        if (active) setStatus(data);
      } catch {
        if (active) setStatus(null);
      } finally {
        if (active) setLoadingStatus(false);
      }
    };

    void loadInitial();

    const onAwake = () => {
      void loadInitial();
    };
    window.addEventListener(BACKEND_AWAKE_EVENT, onAwake);
    return () => {
      active = false;
      window.removeEventListener(BACKEND_AWAKE_EVENT, onAwake);
    };
  }, []);

  const setProvider = useCallback((next: AIProviderName) => {
    setProviderState(next);
    setStoredAIProvider(next);
  }, []);

  return (
    <AIProviderContext.Provider
      value={{
        provider,
        setProvider,
        status,
        loadingStatus,
        refreshStatus,
      }}
    >
      {children}
    </AIProviderContext.Provider>
  );
}

export function useAIProvider(): AIProviderContextValue {
  const ctx = useContext(AIProviderContext);
  if (!ctx) {
    throw new Error("useAIProvider harus dipakai di dalam AIProviderProvider.");
  }
  return ctx;
}
