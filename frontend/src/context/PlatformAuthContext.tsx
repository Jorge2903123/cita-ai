import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { logoutPlatformRemote } from "@/api/platform";
import { setApiContext } from "@/api/runtime";
import type { PlatformLoginResult } from "@/modules/platform/types";

const STORAGE_KEY = "citaai.platform.session";

export interface PlatformSession {
  accessToken: string;
  /** Momento (epoch ms) en que vence el token. */
  expiresAt: number;
}

export interface PlatformAuthContextValue {
  session: PlatformSession | null;
  isAuthenticated: boolean;
  login: (result: PlatformLoginResult) => void;
  logout: () => void;
}

export const PlatformAuthContext = createContext<PlatformAuthContextValue | null>(null);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readStoredSession(): PlatformSession | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      !isRecord(parsed) ||
      typeof parsed.accessToken !== "string" ||
      typeof parsed.expiresAt !== "number" ||
      parsed.expiresAt <= Date.now()
    ) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return { accessToken: parsed.accessToken, expiresAt: parsed.expiresAt };
  } catch {
    return null;
  }
}

function persistSession(session: PlatformSession | null): void {
  if (typeof window === "undefined") return;
  if (session) {
    // El token de plataforma vive solo en la pestaña; no se guarda en localStorage (sección 9).
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } else {
    window.sessionStorage.removeItem(STORAGE_KEY);
  }
}

export function PlatformAuthProvider({ children }: { children: ReactNode }) {
  // El token debe estar en el contexto de la API antes de que las vistas hijas disparen consultas.
  const [session, setSession] = useState<PlatformSession | null>(() => {
    const stored = readStoredSession();
    setApiContext({ platformToken: stored?.accessToken ?? null });
    return stored;
  });
  const sessionRef = useRef(session);
  sessionRef.current = session;

  useEffect(() => {
    persistSession(session);
    setApiContext({ platformToken: session?.accessToken ?? null });
  }, [session]);

  const login = useCallback((result: PlatformLoginResult) => {
    const next: PlatformSession = {
      accessToken: result.accessToken,
      expiresAt: Date.now() + Math.max(1, result.expiresIn) * 1000,
    };
    persistSession(next);
    setApiContext({ platformToken: next.accessToken });
    setSession(next);
  }, []);

  const clearSession = useCallback(() => {
    persistSession(null);
    setApiContext({ platformToken: null });
    setSession(null);
  }, []);

  const logout = useCallback(() => {
    const token = sessionRef.current?.accessToken;
    if (token) {
      void logoutPlatformRemote(token);
    }
    clearSession();
  }, [clearSession]);

  // Un 401 en una ruta de plataforma: el token venció o la sesión se cerró en otro lado.
  useEffect(() => {
    window.addEventListener("citaai:platform-unauthorized", clearSession);
    return () => window.removeEventListener("citaai:platform-unauthorized", clearSession);
  }, [clearSession]);

  const value = useMemo<PlatformAuthContextValue>(
    () => ({
      session,
      isAuthenticated: Boolean(session),
      login,
      logout,
    }),
    [session, login, logout],
  );

  return <PlatformAuthContext.Provider value={value}>{children}</PlatformAuthContext.Provider>;
}
