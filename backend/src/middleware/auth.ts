import type { Request, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import type { MembershipRole } from "../../generated/prisma/client";
import { ForbiddenError, UnauthorizedError } from "../lib/errors";
import { prisma } from "../lib/prisma";

interface AccessTokenPayload {
  sub: string;
}

export function signAccessToken(userId: string): string {
  const options: jwt.SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as NonNullable<jwt.SignOptions["expiresIn"]>,
  };
  return jwt.sign({ sub: userId }, env.JWT_SECRET, options);
}

export function readBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token.length > 0 ? token : null;
}

export function verifyAccessToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (typeof payload === "string" || typeof payload.sub !== "string") {
      return null;
    }
    return payload.sub;
  } catch {
    return null;
  }
}

export function tenantSlugFromRequest(req: Request): string | null {
  const raw = req.headers["x-tenant-slug"] ?? req.headers["x-tenant-id"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  const slug = value.trim().toLowerCase();
  return slug.length > 0 ? slug : null;
}

export async function loadTenantBySlug(slug: string) {
  return prisma.tenant.findUnique({ where: { slug } });
}

export async function loadMembership(userId: string, tenantId: string) {
  return prisma.membership.findUnique({
    where: { userId_tenantId: { userId, tenantId } },
  });
}

async function authenticate(req: Request): Promise<{
  userId: string;
  role: MembershipRole;
  tenantId: string;
  tenantSlug: string;
}> {
  const token = readBearerToken(req);
  if (!token) {
    throw new UnauthorizedError();
  }

  const userId = verifyAccessToken(token);
  if (!userId) {
    throw new UnauthorizedError("Tu sesión expiró. Vuelve a iniciar sesión.");
  }

  const slug = tenantSlugFromRequest(req);
  if (!slug) {
    throw new UnauthorizedError("Falta indicar el negocio en la petición.");
  }

  const tenant = await loadTenantBySlug(slug);
  if (!tenant) {
    throw new UnauthorizedError("El negocio no existe.");
  }

  const membership = await loadMembership(userId, tenant.id);
  if (!membership) {
    throw new ForbiddenError("No tienes acceso a este negocio.");
  }

  req.tenant = tenant;
  return {
    userId,
    role: membership.role,
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
  };
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    req.auth = await authenticate(req);
    next();
  } catch (error) {
    next(error);
  }
};

export const optionalAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = readBearerToken(req);
    if (token) {
      const userId = verifyAccessToken(token);
      const slug = tenantSlugFromRequest(req);
      if (userId && slug) {
        const tenant = await loadTenantBySlug(slug);
        if (tenant) {
          const membership = await loadMembership(userId, tenant.id);
          if (membership) {
            req.tenant = tenant;
            req.auth = {
              userId,
              role: membership.role,
              tenantId: tenant.id,
              tenantSlug: tenant.slug,
            };
          }
        }
      }
    }
    next();
  } catch (error) {
    next(error);
  }
};

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.auth) {
    next(new UnauthorizedError());
    return;
  }
  if (req.auth.role !== "ADMIN") {
    next(new ForbiddenError("Solo el administrador puede realizar esta acción."));
    return;
  }
  next();
};

export function requireTenant(req: Request) {
  if (!req.tenant) {
    throw new UnauthorizedError("Falta indicar el negocio en la petición.");
  }
  return req.tenant;
}

export function requireAuthContext(req: Request) {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  return req.auth;
}
