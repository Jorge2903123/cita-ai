import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { MembershipRole, User } from "../../generated/prisma/client";
import { ApiError, UnauthorizedError } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { parseBody } from "../lib/validation";
import {
  readBearerToken,
  requireAuth,
  signAccessToken,
  tenantSlugFromRequest,
  verifyAccessToken,
} from "../middleware/auth";
import { requireAuthContext } from "../middleware/auth";

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().trim().min(3, "Escribe tu correo.").max(255),
  password: z.string().min(1, "Escribe tu contraseña."),
  tenantSlug: z.string().trim().min(1).max(80).optional(),
});

export function serializeUser(user: User, role: MembershipRole, tenantSlug: string) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: role.toLowerCase(),
    tenant_id: tenantSlug,
  };
}

authRouter.post("/login", async (req, res) => {
  const input = parseBody(loginSchema, req.body);
  const slug = (tenantSlugFromRequest(req) ?? input.tenantSlug ?? "").toLowerCase();

  if (!slug) {
    throw new ApiError(
      "Falta indicar el negocio. Abre el enlace de tu negocio e intenta de nuevo.",
      400,
      "TENANT_REQUIRED",
    );
  }

  const tenant = await prisma.tenant.findUnique({ where: { slug } });
  if (!tenant) {
    throw new ApiError("No encontramos ese negocio.", 404, "TENANT_NOT_FOUND");
  }

  const user = await prisma.user.findUnique({
    where: { email: input.email.toLowerCase() },
    include: { memberships: { where: { tenantId: tenant.id } } },
  });

  const membership = user?.memberships[0];

  if (!user || !membership) {
    throw new UnauthorizedError("Correo o contraseña incorrectos.");
  }

  const validPassword = await bcrypt.compare(input.password, user.passwordHash);

  if (!validPassword) {
    throw new UnauthorizedError("Correo o contraseña incorrectos.");
  }

  res.json({
    access_token: signAccessToken(user.id),
    user: serializeUser(user, membership.role, tenant.slug),
  });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const auth = requireAuthContext(req);
  const user = await prisma.user.findUnique({ where: { id: auth.userId } });

  if (!user) {
    throw new UnauthorizedError();
  }

  res.json({ user: serializeUser(user, auth.role, auth.tenantSlug) });
});

authRouter.get("/memberships", async (req, res) => {
  const token = readBearerToken(req);
  const userId = token ? verifyAccessToken(token) : null;

  if (!userId) {
    throw new UnauthorizedError();
  }

  const memberships = await prisma.membership.findMany({
    where: { userId },
    include: { tenant: { select: { slug: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });

  res.json({
    memberships: memberships.map((membership) => ({
      tenant_id: membership.tenant.slug,
      tenant_name: membership.tenant.name,
      role: membership.role.toLowerCase(),
    })),
  });
});
