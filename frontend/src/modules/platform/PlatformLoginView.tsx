import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { loginPlatform } from "@/api/platform";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { APP_ENV } from "@/config/env";
import { usePlatformAuth } from "@/hooks/usePlatformAuth";
import { MOCK_PLATFORM_PASSWORD, MOCK_PLATFORM_USER } from "@/api/mock/platform";
import { toApiError } from "@/utils/errors";

/** Acceso de la consola de superadmin (`POST /platform/auth/login`, spec 012). */
export default function PlatformLoginView() {
  const { isAuthenticated, login } = usePlatformAuth();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usuario, setUsuario] = useState(APP_ENV.useMockApi ? MOCK_PLATFORM_USER : "");
  const [clave, setClave] = useState(APP_ENV.useMockApi ? MOCK_PLATFORM_PASSWORD : "");

  if (isAuthenticated) {
    return <Navigate to="/platform" replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!usuario.trim() || !clave) {
      setError("Escribe tu usuario y contraseña de plataforma.");
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      const session = await loginPlatform({ usuario, clave });
      login(session);
      navigate("/platform", { replace: true });
    } catch (caught) {
      setError(toApiError(caught).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-lg shadow-indigo-500/30">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
            {APP_ENV.appName} · Plataforma
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">Consola de superadmin</h1>
          <p className="mt-1.5 text-sm text-slate-400">Alta, configuración y suspensión de negocios.</p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Usuario"
              value={usuario}
              onChange={(event) => setUsuario(event.target.value)}
              placeholder="superadmin"
              autoComplete="username"
              required
            />

            <Input
              label="Contraseña"
              type="password"
              value={clave}
              onChange={(event) => setClave(event.target.value)}
              placeholder="Contraseña"
              autoComplete="current-password"
              required
            />

            {error ? (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </p>
            ) : null}

            <Button type="submit" className="w-full" isLoading={isSubmitting}>
              Entrar a la plataforma
            </Button>
          </form>

          {APP_ENV.useMockApi ? (
            <p className="mt-4 rounded-lg border border-dashed border-zinc-200 bg-zinc-50 px-3 py-2 text-center text-[11px] text-zinc-500">
              Modo demo: usuario <span className="font-mono text-zinc-800">{MOCK_PLATFORM_USER}</span> y contraseña{" "}
              <span className="font-mono text-zinc-800">{MOCK_PLATFORM_PASSWORD}</span>.
            </p>
          ) : null}
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-500">
          Acceso independiente del dashboard de los negocios.
        </p>
      </div>
    </div>
  );
}
