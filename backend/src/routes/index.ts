import { Router } from "express";
import { appointmentsRouter } from "./appointments";
import { authRouter } from "./auth";
import { bootstrapRouter } from "./bootstrap";
import { customersRouter } from "./customers";
import { healthRouter } from "./health";
import { paymentsRouter } from "./payments";
import { provisioningRouter } from "./provisioning";
import { publicRouter } from "./public";
import { servicesRouter } from "./services";
import { staffRouter } from "./staff";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/bootstrap", bootstrapRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/appointments", appointmentsRouter);
apiRouter.use("/customers", customersRouter);
apiRouter.use("/services", servicesRouter);
apiRouter.use("/payments", paymentsRouter);
apiRouter.use("/staff", staffRouter);
apiRouter.use("/public", publicRouter);
apiRouter.use("/provisioning", provisioningRouter);
