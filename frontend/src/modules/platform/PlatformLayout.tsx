import { Outlet } from "react-router-dom";
import { LogOut, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { usePlatformAuth } from "@/hooks/usePlatformAuth";
import { APP_ENV } from "@/config/env";

/** Marco de la consola de superadmin: barra propia, sin menú del negocio (spec 012). */
export function PlatformLayout() {
  const { logout } = usePlatformAuth();

  return (
    <div className="min-h-screen bg-zinc-50">
      <header className="bg-slate-950 text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500 text-white">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{APP_ENV.appName} · Plataforma</p>
            <p className="truncate text-[11px] text-slate-400">Consola de superadmin</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            leftIcon={<LogOut className="h-3.5 w-3.5" />}
            className="ml-auto text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            Salir
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
