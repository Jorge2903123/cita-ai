import type { MembershipRole, Tenant } from "../../generated/prisma/client";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        role: MembershipRole;
        tenantId: string;
        tenantSlug: string;
      };
      tenant?: Tenant;
    }
  }
}

export {};
