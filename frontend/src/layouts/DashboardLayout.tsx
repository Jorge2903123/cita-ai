import { useState } from "react";
import { Outlet } from "react-router-dom";
import { useTenant } from "@/hooks/useTenant";
import { Navbar } from "./partials/Navbar";
import { Sidebar } from "./partials/Sidebar";

export function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { tenantId } = useTenant();
  const patternTenant = tenantId ?? "default";

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="lg:pl-72">
        <Navbar onMenuClick={() => setSidebarOpen(true)} />
        <main
          data-tenant-pattern={patternTenant}
          className="tenant-pattern-bg mx-auto min-h-[calc(100vh-4rem)] w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
