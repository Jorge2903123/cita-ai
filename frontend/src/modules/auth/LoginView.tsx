import { useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Building2 } from "lucide-react";
import { loginWithPassword } from "@/api/auth";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { APP_ENV } from "@/config/env";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/hooks/useTenant";
import {
  ROLE_LABELS,
  USER_ROLES,
  type UserRole,
} from "@/types/tenant";
import { toApiError } from "@/utils/errors";
import { isUserRole, sessionBelongsToTenant } from "@/utils/tenant";

function isSafeRedirect(value: string | null): value is string {
  return Boolean(value && value.startsWith("/") && !value.startsWith("//"));
}

export default function LoginView() {
  const { session, login } = useAuth();
  const { tenant, tenantId } = useTenant();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState(APP_ENV.useMockApi ? "demo@citaai.com" : "");
  const [password, setPassword] = useState(APP_ENV.useMockApi ? "demo1234" : "");

  // Tenant comes from the URL (/t/:slug or ?tenant= dev fallback), not from a UI selector.
  const tenantSlug = tenantId ?? searchParams.get("tenant") ?? APP_ENV.defaultTenant ?? "";
  const redirectParam = searchParams.get("redirect");
  const destination = isSafeRedirect(redirectParam)
    ? redirectParam
    : tenantSlug
      ? `/t/${encodeURIComponent(tenantSlug)}`
      : "/";
  const roleParam = searchParams.get("role");
  const demoRole: UserRole = isUserRole(roleParam) ? roleParam : "admin";

  // Con la API real, una sesión de otro negocio no cuenta: hay que iniciar sesión en este.
  if (sessionBelongsToTenant(session, tenantSlug, APP_ENV.useMockApi)) {
    return <Navigate to={destination} replace />;
  }

  const handleRoleChange = (role: UserRole) => {
    const next = new URLSearchParams(searchParams);
    next.set("role", role);
    if (tenantSlug && !next.get("tenant")) next.set("tenant", tenantSlug);
    setSearchParams(next, { replace: true });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!tenantSlug) {
      setError("Abre el enlace de tu negocio para iniciar sesión.");
      return;
    }
    setError(null);
    setIsSubmitting(true);

    try {
      const nextSession = await loginWithPassword(
        { email, password },
        tenantSlug,
      );
      login(nextSession);
      navigate(destination, { replace: true });
    } catch (caught) {
      setError(toApiError(caught).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const workspaceName = tenant?.name ?? (tenantSlug ? "Tu negocio" : "Cita:AI");
  const primaryColor = tenant?.theme?.primary ?? "#1E3A5F";

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8F9FA] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl shadow-sm"
            style={{ backgroundColor: primaryColor, color: "#ffffff" }}
          >
            <Building2 className="h-6 w-6" />
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-zinc-400">
            {APP_ENV.appName}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900">
            Iniciar sesión
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500">
            {tenantSlug ? (
              <>Accede al espacio de <span className="font-medium text-zinc-700">{workspaceName}</span></>
            ) : (
              "Abre el enlace de tu negocio para continuar."
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Correo electrónico"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="tu@negocio.com"
              autoComplete="email"
              required
            />

            <Input
              label="Contraseña"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Contraseña"
              autoComplete="current-password"
              required
            />

            {APP_ENV.useMockApi ? (
              <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/70 p-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                  Rol de prueba
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {USER_ROLES.map((role) => {
                    const active = demoRole === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => handleRoleChange(role)}
                        className="rounded-md border px-2.5 py-1.5 text-xs font-medium transition"
                        style={{
                          borderColor: active ? primaryColor : "#e4e4e7",
                          backgroundColor: active ? primaryColor : "#ffffff",
                          color: active ? "#ffffff" : "#52525b",
                        }}
                      >
                        {ROLE_LABELS[role]}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {error ? (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </p>
            ) : null}

            <Button
              type="submit"
              className="w-full"
              isLoading={isSubmitting}
              style={{ backgroundColor: primaryColor, color: "#ffffff" }}
            >
              Entrar al workspace
            </Button>
          </form>
        </div>

        <p className="mt-4 text-center text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5" />
            Acceso por enlace de negocio · Cita:AI
          </span>
        </p>
      </div>
    </div>
  );
}
