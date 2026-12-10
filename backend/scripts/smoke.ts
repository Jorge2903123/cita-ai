/**
 * Smoke test del backend núcleo.
 *
 * Uso:
 *   1. npm run dev        (en otra terminal)
 *   2. npm run smoke
 *
 * Crea dos negocios temporales, prueba los flujos principales y los borra.
 */

const BASE_URL = process.env["SMOKE_BASE_URL"] ?? "http://localhost:3000/api/v1";
const PROVISIONING_KEY = process.env["PROVISIONING_KEY"] ?? "dev-provisioning-key";

let passed = 0;
const failures: string[] = [];

interface ApiResponse {
  status: number;
  data: unknown;
}

async function request(
  method: string,
  path: string,
  options: { token?: string; tenant?: string; body?: unknown; provisioning?: boolean } = {},
): Promise<ApiResponse> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  if (options.tenant) {
    headers["X-Tenant-Slug"] = options.tenant;
    headers["X-Tenant-Id"] = options.tenant;
  }
  if (options.provisioning) headers["X-Provisioning-Key"] = PROVISIONING_KEY;

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  return { status: response.status, data };
}

function record(name: string, condition: boolean, detail?: unknown) {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}`);
    return;
  }
  failures.push(name);
  console.log(`FAIL  ${name}`);
  if (detail !== undefined) {
    console.log("      ", JSON.stringify(detail));
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return (value ?? {}) as Record<string, unknown>;
}

async function main() {
  const suffix = Date.now().toString(36);
  const slugA = `smoke-a-${suffix}`;
  const slugB = `smoke-b-${suffix}`;
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const health = await request("GET", "/health");
  record("health responde ok", health.status === 200 && asRecord(health.data)["status"] === "ok", health);

  const provisionA = await request("POST", "/provisioning/tenants", {
    provisioning: true,
    body: {
      slug: slugA,
      name: "Smoke Barbería A",
      businessType: "barbershop",
      adminEmail: `admin-a-${suffix}@smoke.test`,
      adminName: "Admin Smoke A",
      adminPassword: "Smoke1234!",
    },
  });
  record("provisiona negocio A", provisionA.status === 201, provisionA);

  const provisionB = await request("POST", "/provisioning/tenants", {
    provisioning: true,
    body: {
      slug: slugB,
      name: "Smoke Vet B",
      businessType: "veterinary",
      adminEmail: `admin-b-${suffix}@smoke.test`,
      adminName: "Admin Smoke B",
      adminPassword: "Smoke1234!",
    },
  });
  record("provisiona negocio B", provisionB.status === 201, provisionB);

  try {
    const loginA = await request("POST", "/auth/login", {
      tenant: slugA,
      body: { email: `admin-a-${suffix}@smoke.test`, password: "Smoke1234!" },
    });
    const tokenA = String(asRecord(asRecord(loginA.data)["user"])["id"] ? asRecord(loginA.data)["access_token"] : "");
    record("login admin A", loginA.status === 200 && tokenA.length > 0, loginA);

    const loginB = await request("POST", "/auth/login", {
      tenant: slugB,
      body: { email: `admin-b-${suffix}@smoke.test`, password: "Smoke1234!" },
    });
    const tokenB = String(asRecord(loginB.data)["access_token"] ?? "");
    record("login admin B", loginB.status === 200 && tokenB.length > 0, loginB);

    const bootstrap = await request("GET", `/bootstrap/${slugA}`);
    const bootstrapTenant = asRecord(asRecord(bootstrap.data)["tenant"]);
    record(
      "bootstrap devuelve tenant_id = slug",
      bootstrap.status === 200 && bootstrapTenant["tenant_id"] === slugA,
      bootstrap,
    );

    const serviceA = await request("POST", "/services", {
      token: tokenA,
      tenant: slugA,
      body: {
        name: `Servicio smoke ${suffix}`,
        category: "Pruebas",
        durationMin: 30,
        priceMxn: 199.5,
      },
    });
    const serviceAId = String(asRecord(serviceA.data)["id"] ?? "");
    record("crea servicio A", serviceA.status === 201 && serviceAId.length > 0, serviceA);

    const serviceB = await request("POST", "/services", {
      token: tokenB,
      tenant: slugB,
      body: {
        name: `Servicio smoke B ${suffix}`,
        category: "Pruebas",
        durationMin: 30,
        priceMxn: 250,
      },
    });
    const serviceBId = String(asRecord(serviceB.data)["id"] ?? "");
    record("crea servicio B", serviceB.status === 201 && serviceBId.length > 0, serviceB);

    const customerA = await request("POST", "/customers", {
      token: tokenA,
      tenant: slugA,
      body: {
        name: "Cliente Smoke",
        phone: `55${suffix.replace(/\D/g, "").slice(-8).padStart(8, "0")}`,
        whatsappOptIn: true,
        metadata: { style: "Fade" },
      },
    });
    const customerAId = String(asRecord(customerA.data)["id"] ?? "");
    record("crea cliente A con teléfono E.164", customerA.status === 201 && String(asRecord(customerA.data)["phone"]).startsWith("+52"), customerA);

    const staffA = await request("POST", "/staff", {
      token: tokenA,
      tenant: slugA,
      body: {
        name: "Barbero Smoke",
        roleLabel: "Barbero",
        activeDays: [1, 2, 3, 4, 5, 6],
        start: "09:00",
        end: "18:00",
      },
    });
    const staffAId = String(asRecord(staffA.data)["id"] ?? "");
    record("crea profesional A", staffA.status === 201 && staffAId.length > 0, staffA);

    const appointmentA = await request("POST", "/appointments", {
      token: tokenA,
      tenant: slugA,
      body: {
        date: tomorrow,
        start: "12:00",
        customerId: customerAId,
        serviceId: serviceAId,
        staffId: staffAId,
        note: "Cita smoke",
      },
    });
    const appointmentAId = String(asRecord(appointmentA.data)["id"] ?? "");
    const confirmationToken = String(asRecord(appointmentA.data)["confirmation_token"] ?? "");
    record(
      "crea cita A con enlace de confirmación",
      appointmentA.status === 201 && appointmentAId.length > 0 && confirmationToken.length > 0,
      appointmentA,
    );

    const overlap = await request("POST", "/appointments", {
      token: tokenA,
      tenant: slugA,
      body: {
        date: tomorrow,
        start: "12:00",
        customerId: customerAId,
        serviceId: serviceAId,
        staffId: staffAId,
      },
    });
    record("rechaza cita encimada (409)", overlap.status === 409, overlap);

    const crossTenantService = await request("POST", "/appointments", {
      token: tokenA,
      tenant: slugA,
      body: {
        date: tomorrow,
        start: "13:00",
        customerId: customerAId,
        serviceId: serviceBId,
        staffId: staffAId,
      },
    });
    record("rechaza servicio de otro tenant (404)", crossTenantService.status === 404, crossTenantService);

    const crossTenantRead = await request("GET", "/appointments", {
      token: tokenB,
      tenant: slugA,
    });
    record("bloquea lectura cruzada entre tenants (403)", crossTenantRead.status === 403, crossTenantRead);

    const publicAppointment = await request("GET", `/public/appointments/${confirmationToken}`);
    record(
      "consulta pública de cita por token",
      publicAppointment.status === 200 &&
        asRecord(asRecord(publicAppointment.data)["business"])["tenant_id"] === slugA,
      publicAppointment,
    );

    const confirmed = await request("POST", `/public/appointments/${confirmationToken}/confirm`);
    record(
      "confirma cita sin cuenta",
      confirmed.status === 200 &&
        asRecord(asRecord(confirmed.data)["appointment"])["status"] === "confirmed",
      confirmed,
    );

    const staffToken = await request("POST", `/staff/${staffAId}/access-token`, {
      token: tokenA,
      tenant: slugA,
    });
    const staffTokenValue = String(asRecord(staffToken.data)["token"] ?? "");
    record("genera token/QR de staff", staffToken.status === 201 && staffTokenValue.length > 0, staffToken);

    const publicAvailability = await request("GET", `/public/staff-availability/${staffTokenValue}`);
    record("consulta disponibilidad por token", publicAvailability.status === 200, publicAvailability);

    const updateAvailability = await request("PUT", `/public/staff-availability/${staffTokenValue}`, {
      body: { status: "break", start: "10:00", end: "17:00" },
    });
    record(
      "staff actualiza su disponibilidad por token",
      updateAvailability.status === 200 && asRecord(updateAvailability.data)["status"] === "break",
      updateAvailability,
    );

    const payment = await request("POST", "/payments", {
      token: tokenA,
      tenant: slugA,
      body: {
        date: tomorrow,
        concept: "Servicio smoke",
        customerName: "Cliente Smoke",
        customerId: customerAId,
        method: "card",
        amountMxn: 199.5,
      },
    });
    record("registra cobro", payment.status === 201, payment);

    const summary = await request("GET", `/payments/summary?date=${tomorrow}`, {
      token: tokenA,
      tenant: slugA,
    });
    record(
      "resumen del día",
      summary.status === 200 && Number(asRecord(summary.data)["totalPaidMxn"]) === 199.5,
      summary,
    );

    const methods = await request("GET", `/payments/methods?date=${tomorrow}`, {
      token: tokenA,
      tenant: slugA,
    });
    record(
      "desglose por método",
      methods.status === 200 && Number(asRecord(methods.data)["cardMxn"]) === 199.5,
      methods,
    );
  } finally {
    const cleanupA = await request("DELETE", `/provisioning/tenants/${slugA}`, { provisioning: true });
    const cleanupB = await request("DELETE", `/provisioning/tenants/${slugB}`, { provisioning: true });
    record("limpia negocios temporales", cleanupA.status === 204 && cleanupB.status === 204, {
      cleanupA,
      cleanupB,
    });
  }

  console.log(`\n${passed} pruebas pasaron, ${failures.length} fallaron.`);

  if (failures.length > 0) {
    console.error(`Fallaron: ${failures.join(", ")}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
