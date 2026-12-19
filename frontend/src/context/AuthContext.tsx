"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  ApiError,
  apiFetch,
  BACKEND_AWAKE_EVENT,
  clearStoredAuthToken,
  getStoredAuthToken,
  setStoredAuthToken,
  UNAUTHORIZED_EVENT,
} from "@/lib/api";
import { clearAllCache } from "@/lib/cache";
import { AuthSessionResponse, AuthUser } from "@/types/auth";

interface AuthContextValue {
  user: AuthUser | null;
  loadingAuth: boolean;
  login: (username: string, password: string) => Promise<AuthUser>;
  register: (
    name: string,
    username: string,
    password: string
  ) => Promise<AuthUser>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);

  const refreshUser = useCallback(async () => {
    const token = getStoredAuthToken();
    if (!token) {
      setUser(null);
      setLoadingAuth(false);
      return;
    }

    try {
      const me = await apiFetch<AuthUser>("/api/auth/me");
      setUser(me);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearStoredAuthToken();
        setUser(null);
      }
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const loadMe = async () => {
      const token = getStoredAuthToken();
      if (!token) {
        if (!active) return;
        setUser(null);
        setLoadingAuth(false);
        return;
      }

      try {
        const me = await apiFetch<AuthUser>("/api/auth/me");
        if (!active) return;
        setUser(me);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          clearStoredAuthToken();
          setUser(null);
        }
      } finally {
        if (active) setLoadingAuth(false);
      }
    };

    void loadMe();

    const onUnauthorized = () => {
      clearStoredAuthToken();
      clearAllCache();
      setUser(null);
      setLoadingAuth(false);
    };

    const onBackendAwake = () => {
      void loadMe();
    };

    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    window.addEventListener(BACKEND_AWAKE_EVENT, onBackendAwake);
    return () => {
      active = false;
      window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
      window.removeEventListener(BACKEND_AWAKE_EVENT, onBackendAwake);
    };
  }, []);

  const login = useCallback(
    async (username: string, password: string): Promise<AuthUser> => {
      const res = await apiFetch<AuthSessionResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      setStoredAuthToken(res.token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const register = useCallback(
    async (
      name: string,
      username: string,
      password: string
    ): Promise<AuthUser> => {
      const res = await apiFetch<AuthSessionResponse>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, username, password }),
      });
      setStoredAuthToken(res.token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const logout = useCallback(() => {
    clearStoredAuthToken();
    clearAllCache();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loadingAuth,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth harus dipakai di dalam AuthProvider.");
  }
  return ctx;
}
