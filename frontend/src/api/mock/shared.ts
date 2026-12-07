import { isUserRole } from "@/utils/tenant";
import type { UserRole } from "@/types/tenant";

export function readDemoRole(): UserRole {
  if (typeof window === "undefined") {
    return "admin";
  }

  const role = new URLSearchParams(window.location.search).get("role");
  return isUserRole(role) ? role : "admin";
}

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}
