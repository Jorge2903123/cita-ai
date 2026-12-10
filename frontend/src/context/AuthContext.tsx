import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { fetchCurrentUser, logoutRemote } from "@/api/auth";
import { setApiContext } from "@/api/runtime";
import type { AuthSession, AuthUser } from "@/types/tenant";
import { isUserRole } from "@/utils/tenant";

const STORAGE_KEY = "citaai.auth.session";

export interface AuthContextValue {
  session: AuthSession | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  canHydrateFromBootstrap: boolean;
  login: (session: AuthSession) => void;
  logout: () => void;
  hydrateSession: (session: AuthSession) => void;
  /**
   * Vuelve a leer el usuario de la sesión (`GET /auth/me`) tras cambiar algo de uno mismo (nombre, correo,
   * profesional ligado). En modo mock no hay servidor: se aplica `fallback`.
   */
  refreshUser: (fallback?: Partial<AuthUser>) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isAuthSession(value: unknown): value is AuthSession {
  if (!isRecord(value) || typeof value.access_token !== "string") {
    return false;
  }

  const user = value.user;
  return (
    isRecord(user) &&
    typeof user.id === "string" &&
    typeof user.name === "string" &&
    typeof user.email === "string" &&
    typeof user.tenant_id === "string" &&
    isUserRole(user.role)
  );
}

function readStoredSession(): AuthSession | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    return isAuthSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function persistSession(session: AuthSession | null): void {
  if (typeof window === "undefined") {
    return;
  }

  if (session) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } else {
    window.localStorage.removeItem(STORAGE_KEY);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(readStoredSession);
  const [canHydrateFromBootstrap, setCanHydrateFromBootstrap] = useState(true);
  const didLogout = useRef(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  // Token ya validado con el servidor (recién emitido por el login o confirmado con /auth/me).
  const validatedToken = useRef<string | null>(null);

  useEffect(() => {
    persistSession(session);
    setApiContext({ token: session?.access_token ?? null });
  }, [session]);

  // Sesión leída de localStorage: se confirma una vez con GET /auth/me. Si el token ya no sirve
  // (vencido, o un login en otro dispositivo lo reemplazó), el 401 dispara `citaai:unauthorized`.
  // Un error de red no cierra la sesión.
  useEffect(() => {
    const token = session?.access_token;
    if (!token || validatedToken.current === token) {
      return;
    }
    validatedToken.current = token;

    let active = true;
    fetchCurrentUser()
      .then((user) => {
        if (!active || !user) return;
        setSession((current) =>
          current && current.access_token === token ? { ...current, user } : current,
        );
      })
      .catch(() => {
        // 401 ya lo maneja el cliente HTTP; otros errores no invalidan la sesión.
      });

    return () => {
      active = false;
    };
  }, [session?.access_token]);

  const login = useCallback((nextSession: AuthSession) => {
    didLogout.current = false;
    validatedToken.current = nextSession.access_token;
    setCanHydrateFromBootstrap(true);
    persistSession(nextSession);
    setApiContext({ token: nextSession.access_token });
    setSession(nextSession);
  }, []);

  const hydrateSession = useCallback((nextSession: AuthSession) => {
    if (didLogout.current) {
      return;
    }

    setSession((current) => current ?? nextSession);
  }, []);

  // Cierra la sesión solo en este navegador.
  const clearSession = useCallback(() => {
    didLogout.current = true;
    validatedToken.current = null;
    setCanHydrateFromBootstrap(false);
    persistSession(null);
    setApiContext({ token: null });
    setSession(null);
  }, []);

  const refreshUser = useCallback(async (fallback?: Partial<AuthUser>) => {
    const token = sessionRef.current?.access_token;
    if (!token) return;
    let user: AuthUser | null = null;
    try {
      user = await fetchCurrentUser();
    } catch {
      return; // un 401 ya lo maneja el cliente HTTP; con otro error se queda lo que había
    }
    setSession((current) => {
      if (!current || current.access_token !== token) return current;
      if (user) return { ...current, user };
      return fallback ? { ...current, user: { ...current.user, ...fallback } } : current;
    });
  }, []);

  // "Salir": invalida el token en el servidor (POST /auth/logout) y cierra la sesión local sin esperar.
  const logout = useCallback(() => {
    const token = sessionRef.current?.access_token;
    if (token) {
      void logoutRemote(token);
    }
    clearSession();
  }, [clearSession]);

  // Un 401 de la API: el token ya no sirve, no tiene caso avisar al servidor.
  useEffect(() => {
    window.addEventListener("citaai:unauthorized", clearSession);
    return () =>
      window.removeEventListener("citaai:unauthorized", clearSession);
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isAuthenticated: Boolean(session),
      canHydrateFromBootstrap,
      login,
      logout,
      hydrateSession,
      refreshUser,
    }),
    [session, canHydrateFromBootstrap, login, logout, hydrateSession, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
