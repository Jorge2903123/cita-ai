import { Router } from "express";
import { serializeTenant } from "../lib/serializers";
import { prisma } from "../lib/prisma";
import { optionalAuth, signAccessToken } from "../middleware/auth";
import { serializeUser } from "./auth";

export const bootstrapRouter = Router();

bootstrapRouter.get("/:slug", optionalAuth, async (req, res) => {
  const slug = String(req.params["slug"] ?? "").toLowerCase();

  const tenant = await prisma.tenant.findUnique({ where: { slug } });

  if (!tenant) {
    res.status(404).json({
      message: `No encontramos el negocio "${slug}".`,
      code: "TENANT_NOT_FOUND",
    });
    return;
  }

  const payload: {
    tenant: ReturnType<typeof serializeTenant>;
    session?: { access_token: string; user: ReturnType<typeof serializeUser> };
  } = { tenant: serializeTenant(tenant) };

  if (req.auth) {
    const user = await prisma.user.findUnique({ where: { id: req.auth.userId } });
    if (user) {
      payload.session = {
        access_token: signAccessToken(user.id),
        user: serializeUser(user, req.auth.role, tenant.slug),
      };
    }
  }

  res.json(payload);
});
