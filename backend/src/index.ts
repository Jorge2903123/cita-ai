import "dotenv/config";
import express from "express";
import { twilioRouter } from "./routes/twilio.routes.js";

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.use(express.urlencoded({ extended: false }));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "cita-ai-backend" });
});

app.use("/api/webhooks/twilio", twilioRouter);

app.listen(port, () => {
  console.log(`[cita-ai-backend] Servidor escuchando en http://localhost:${port}`);
});
