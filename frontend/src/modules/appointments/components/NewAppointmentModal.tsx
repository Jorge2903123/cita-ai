import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Search, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useAuth } from "@/hooks/useAuth";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { cn } from "@/utils/cn";
import { ApiError, toApiError } from "@/utils/errors";
import { formatCurrency } from "@/utils/format";
import { addMinutesToTime, minutesToLabel, normalizePhoneE164, toUpperText } from "@/utils/forms";
import { nowInZone, todayInZone } from "@/utils/timezone";
import { AVAILABILITY_LABELS, getAvailabilityIssue } from "../availability";
import {
  useAppointmentsContext,
  useAvailableSlots,
  useBookingProfessionals,
  useBookingServices,
  useCreateAppointment,
  useCreateCustomer,
  useCustomerSearch,
} from "../hooks";
import type { BookingCustomerOption, CreateAppointmentResult } from "../types";

export interface NewAppointmentModalProps {
  open: boolean;
  /** Fecha sugerida (la del día que se está viendo). */
  initialDate: string;
  onClose: () => void;
  onCreated: (result: CreateAppointmentResult) => void;
}

type FieldKey = "customer" | "newName" | "newPhone" | "service" | "professional" | "date" | "start" | "note";
type FieldErrors = Partial<Record<FieldKey, string>>;

// Campo del contrato v1 (details.campos) → campo del formulario.
const API_FIELDS: Record<string, FieldKey> = {
  clienteId: "customer",
  servicioId: "service",
  profesionalId: "professional",
  inicio: "start",
  nota: "note",
  nombre: "newName",
  telefono: "newPhone",
};

function fieldErrorsFrom(error: ApiError): FieldErrors {
  const result: FieldErrors = {};
  for (const [field, message] of Object.entries(error.fields ?? {})) {
    const key = API_FIELDS[field];
    if (key) result[key] = message;
  }
  return result;
}

const SELECT_CLASS =
  "h-10 w-full rounded-xl border bg-white px-3 text-sm text-zinc-900 shadow-sm outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)] disabled:bg-zinc-50 disabled:text-zinc-500";

export function NewAppointmentModal({ open, initialDate, onClose, onCreated }: NewAppointmentModalProps) {
  const t = useDynamicLabel();
  const { user } = useAuth();
  const ctx = useAppointmentsContext();
  const appointmentLabel = t("appointment", "Cita").toLowerCase();
  const customerLabel = t("customer", "Cliente");
  const serviceLabel = t("service", "Servicio");
  const professionalLabel = t("professional", "Profesional");

  // El staff solo agenda para su propio profesional (la API responde 403 con otro).
  const lockedProfessionalId = user?.role === "staff" ? user.professional_id ?? null : null;

  const servicesQuery = useBookingServices();
  const professionalsQuery = useBookingProfessionals();
  const services = useMemo(() => servicesQuery.data ?? [], [servicesQuery.data]);
  const professionals = useMemo(() => professionalsQuery.data ?? [], [professionalsQuery.data]);

  const [customerMode, setCustomerMode] = useState<"search" | "new">("search");
  const [customerQuery, setCustomerQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<BookingCustomerOption | null>(null);
  const [newCustomer, setNewCustomer] = useState({ name: "", phone: "", acceptsWhatsapp: true });
  const [serviceId, setServiceId] = useState("");
  const [professionalId, setProfessionalId] = useState("");
  const [date, setDate] = useState(initialDate);
  const [start, setStart] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const createCustomer = useCreateCustomer();
  const createAppointment = useCreateAppointment();
  const isSaving = createCustomer.isPending || createAppointment.isPending;
  const today = todayInZone(ctx.timeZone);

  // Reinicia el formulario cada vez que se abre.
  useEffect(() => {
    if (!open) return;
    setCustomerMode("search");
    setCustomerQuery("");
    setDebouncedQuery("");
    setSelectedCustomer(null);
    setNewCustomer({ name: "", phone: "", acceptsWhatsapp: true });
    setServiceId("");
    setProfessionalId("");
    setDate(initialDate < today ? today : initialDate);
    setStart("");
    setNote("");
    setErrors({});
    setFormError(null);
    createCustomer.reset();
    createAppointment.reset();
    // Solo al abrir: las demás dependencias cambian en cada render.
  }, [open]);

  // Valores por defecto cuando llega el catálogo.
  useEffect(() => {
    if (open && !serviceId && services[0]) setServiceId(services[0].id);
  }, [open, serviceId, services]);
  useEffect(() => {
    if (!open || professionalId) return;
    if (lockedProfessionalId) {
      // Staff: siempre su propio profesional, aunque aún no aparezca en la lista.
      setProfessionalId(lockedProfessionalId);
      return;
    }
    const preferred =
      professionals.find((p) => p.availability === "available") || professionals[0];
    if (preferred) setProfessionalId(preferred.id);
  }, [open, professionalId, professionals, lockedProfessionalId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(customerQuery.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [customerQuery]);

  const customersQuery = useCustomerSearch(debouncedQuery, open && customerMode === "search" && !selectedCustomer);
  const service = services.find((s) => s.id === serviceId) ?? null;
  const professional = professionals.find((p) => p.id === professionalId) ?? null;
  const durationMin = service?.durationMin ?? 0;
  const end = start && durationMin ? addMinutesToTime(start, durationMin) : "";
  const slotsQuery = useAvailableSlots({ date, serviceId, professionalId }, open && date >= today);
  const slots = (slotsQuery.data ?? []).filter((s) => s.professionalId === professionalId);
  const availabilityIssue = getAvailabilityIssue(professional, date, start, end);

  function clearError(key: FieldKey) {
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  }

  function validate(): { errors: FieldErrors; phone: string | null } {
    const next: FieldErrors = {};
    let phone: string | null = null;
    if (customerMode === "search") {
      if (!selectedCustomer) next.customer = `Elige un ${customerLabel.toLowerCase()} o registra uno nuevo.`;
    } else {
      if (!newCustomer.name.trim()) next.newName = "Escribe el nombre.";
      phone = normalizePhoneE164(newCustomer.phone);
      if (!phone) next.newPhone = "Escribe un teléfono de 10 dígitos, o con + y código de país.";
    }
    if (!serviceId) next.service = `Elige un ${serviceLabel.toLowerCase()}.`;
    if (!professionalId) next.professional = `Elige un ${professionalLabel.toLowerCase()}.`;
    if (!date) next.date = "Elige la fecha.";
    else if (date < today) next.date = "No puedes agendar en una fecha que ya pasó.";
    if (!start) next.start = "Elige una hora libre o escribe la hora.";
    else if (date === today && start < nowInZone(ctx.timeZone).time) next.start = "Esa hora ya pasó.";
    return { errors: next, phone };
  }

  async function submit() {
    const { errors: nextErrors, phone } = validate();
    setErrors(nextErrors);
    setFormError(null);
    if (Object.values(nextErrors).some(Boolean)) return;

    let customerId = selectedCustomer?.id ?? "";

    if (customerMode === "new" && phone) {
      try {
        const created = await createCustomer.mutateAsync({
          name: toUpperText(newCustomer.name.trim()),
          phone,
          acceptsWhatsapp: newCustomer.acceptsWhatsapp,
        });
        // Si la cita falla después, el cliente ya existe: queda elegido para reintentar sin duplicarlo.
        setSelectedCustomer(created);
        setCustomerMode("search");
        customerId = created.id;
      } catch (caught) {
        const error = toApiError(caught);
        if (error.code === "TELEFONO_DUPLICADO") {
          setCustomerMode("search");
          setCustomerQuery(phone.replace(/\D/g, "").slice(-10));
          setErrors({ customer: `${error.message} Elígelo de la lista.` });
          return;
        }
        const fieldErrors = fieldErrorsFrom(error);
        setErrors(fieldErrors);
        if (Object.keys(fieldErrors).length === 0) setFormError(error.message);
        return;
      }
    }

    try {
      const result = await createAppointment.mutateAsync({
        customerId,
        serviceId,
        professionalId,
        date,
        start,
        note: toUpperText(note.trim()),
      });
      onCreated(result);
    } catch (caught) {
      const error = toApiError(caught);
      const fieldErrors = fieldErrorsFrom(error);
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length === 0) setFormError(error.message);
    }
  }

  const catalogError = servicesQuery.error ?? professionalsQuery.error;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title={`Nueva ${appointmentLabel}`}
      description={`La hora de término se calcula con la duración del ${serviceLabel.toLowerCase()}.`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>Cerrar</Button>
          <Button onClick={() => void submit()} isLoading={isSaving}>Guardar</Button>
        </>
      }
    >
      <div className="space-y-4">
        {catalogError ? (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {toApiError(catalogError).message}{" "}
              <button
                type="button"
                className="font-medium underline"
                onClick={() => {
                  void servicesQuery.refetch();
                  void professionalsQuery.refetch();
                }}
              >
                Reintentar
              </button>
            </span>
          </div>
        ) : null}

        {/* Cliente: buscar uno existente o registrarlo aquí mismo */}
        <section className="rounded-xl border border-zinc-200 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-zinc-700">{customerLabel}</span>
            {customerMode === "search" && !selectedCustomer ? (
              <button
                type="button"
                onClick={() => { setCustomerMode("new"); clearError("customer"); }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tenant-primary)] hover:underline"
              >
                <UserPlus className="h-3.5 w-3.5" /> Nuevo {customerLabel.toLowerCase()}
              </button>
            ) : null}
            {customerMode === "new" ? (
              <button
                type="button"
                onClick={() => { setCustomerMode("search"); setErrors((p) => ({ ...p, newName: undefined, newPhone: undefined })); }}
                className="text-xs font-medium text-[var(--tenant-primary)] hover:underline"
              >
                Buscar uno registrado
              </button>
            ) : null}
          </div>

          {customerMode === "search" ? (
            selectedCustomer ? (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-[var(--tenant-primary-soft)]/40 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-zinc-900">{selectedCustomer.name}</p>
                  <p className="text-xs tabular-nums text-zinc-500">{selectedCustomer.phone}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setSelectedCustomer(null)} disabled={isSaving}>Cambiar</Button>
              </div>
            ) : (
              <div>
                <Input
                  value={customerQuery}
                  onChange={(e) => setCustomerQuery(e.target.value)}
                  placeholder="Buscar por nombre o teléfono…"
                  leadingIcon={<Search className="h-4 w-4" />}
                  aria-label={`Buscar ${customerLabel.toLowerCase()}`}
                  error={errors.customer}
                />
                <div className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-zinc-100">
                  {customersQuery.isLoading ? (
                    <p className="px-3 py-3 text-xs text-zinc-500">Buscando…</p>
                  ) : customersQuery.isError ? (
                    <p className="px-3 py-3 text-xs text-rose-600">{toApiError(customersQuery.error).message}</p>
                  ) : (customersQuery.data ?? []).length === 0 ? (
                    <p className="px-3 py-3 text-xs text-zinc-500">
                      {debouncedQuery
                        ? `No encontramos a nadie con esa búsqueda. Puedes registrarlo como nuevo ${customerLabel.toLowerCase()}.`
                        : `Aún no hay ${t("customers", "Clientes").toLowerCase()} registrados. Agrega el primero.`}
                    </p>
                  ) : (
                    (customersQuery.data ?? []).map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => { setSelectedCustomer(option); clearError("customer"); }}
                        className="flex w-full items-center justify-between gap-3 border-b border-zinc-100 px-3 py-2 text-left last:border-0 hover:bg-zinc-50"
                      >
                        <span className="truncate text-sm text-zinc-900">{option.name}</span>
                        <span className="shrink-0 text-xs tabular-nums text-zinc-500">{option.phone}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Nombre"
                value={newCustomer.name}
                onChange={(e) => { setNewCustomer((p) => ({ ...p, name: toUpperText(e.target.value) })); clearError("newName"); }}
                placeholder={`NOMBRE DEL ${customerLabel.toUpperCase()}`}
                error={errors.newName}
              />
              <Input
                label="Teléfono"
                type="tel"
                inputMode="tel"
                value={newCustomer.phone}
                onChange={(e) => { setNewCustomer((p) => ({ ...p, phone: e.target.value })); clearError("newPhone"); }}
                placeholder="55 1234 5678"
                error={errors.newPhone}
                hint={errors.newPhone ? undefined : "10 dígitos; se guarda con +52."}
              />
              <label className="flex items-start gap-2 text-sm text-zinc-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={newCustomer.acceptsWhatsapp}
                  onChange={(e) => setNewCustomer((p) => ({ ...p, acceptsWhatsapp: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 rounded border-zinc-300"
                />
                <span>Acepta recibir mensajes por WhatsApp (recordatorios y confirmación de su {appointmentLabel}).</span>
              </label>
            </div>
          )}
        </section>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">{serviceLabel}</span>
            <select
              value={serviceId}
              onChange={(e) => { setServiceId(e.target.value); setStart(""); clearError("service"); }}
              className={cn(SELECT_CLASS, errors.service ? "border-rose-300" : "border-zinc-200")}
              aria-invalid={Boolean(errors.service)}
              disabled={servicesQuery.isLoading}
            >
              <option value="">{servicesQuery.isLoading ? "Cargando…" : `Elige un ${serviceLabel.toLowerCase()}`}</option>
              {services.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name} · {minutesToLabel(option.durationMin)} · {formatCurrency(option.priceMxn)}
                </option>
              ))}
            </select>
            {errors.service ? <p className="mt-1.5 text-xs text-rose-600">{errors.service}</p> : null}
            {!servicesQuery.isLoading && services.length === 0 && !servicesQuery.isError ? (
              <p className="mt-1.5 text-xs text-zinc-500">Aún no hay {t("services", "Servicios").toLowerCase()} activos. Agrega uno para poder agendar.</p>
            ) : null}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">{professionalLabel}</span>
            <select
              value={professionalId}
              onChange={(e) => { setProfessionalId(e.target.value); setStart(""); clearError("professional"); }}
              className={cn(SELECT_CLASS, errors.professional ? "border-rose-300" : "border-zinc-200")}
              aria-invalid={Boolean(errors.professional)}
              disabled={professionalsQuery.isLoading || Boolean(lockedProfessionalId)}
            >
              <option value="">{professionalsQuery.isLoading ? "Cargando…" : `Elige un ${professionalLabel.toLowerCase()}`}</option>
              {professionals.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}{option.availability !== "available" ? ` · ${AVAILABILITY_LABELS[option.availability]}` : ""}
                </option>
              ))}
            </select>
            {errors.professional ? <p className="mt-1.5 text-xs text-rose-600">{errors.professional}</p> : null}
            {professional ? (
              <p className="mt-1.5 text-[11px] text-zinc-500">
                Hoy está:{" "}
                <span className={cn("font-medium", professional.availability === "available" ? "text-emerald-700" : professional.availability === "break" ? "text-amber-700" : "text-rose-700")}>
                  {AVAILABILITY_LABELS[professional.availability].toLowerCase()}
                </span>
              </p>
            ) : null}
          </label>

          <Input
            label="Fecha"
            type="date"
            min={today}
            value={date}
            onChange={(e) => { setDate(e.target.value); setStart(""); clearError("date"); }}
            error={errors.date}
          />

          <div>
            <Input
              label="Hora de inicio"
              type="time"
              step={300}
              value={start}
              onChange={(e) => { setStart(e.target.value); clearError("start"); }}
              error={errors.start}
              hint={errors.start ? undefined : end ? `Termina a las ${end} (${minutesToLabel(durationMin)}).` : "Elige una hora libre o escríbela."}
            />
          </div>
        </div>

        {/* Horas libres del profesional (API: horariosDisponibles). La hora manual sigue permitida. */}
        <section>
          <p className="mb-1.5 text-sm font-medium text-zinc-700">Horas libres</p>
          {!serviceId || !professionalId ? (
            <p className="text-xs text-zinc-500">Elige {serviceLabel.toLowerCase()} y {professionalLabel.toLowerCase()} para ver las horas libres.</p>
          ) : date < today ? null : slotsQuery.isLoading ? (
            <p className="text-xs text-zinc-500">Buscando horas libres…</p>
          ) : slotsQuery.isError ? (
            <p className="text-xs text-zinc-500">No pudimos cargar las horas libres. Puedes escribir la hora.</p>
          ) : slots.length === 0 ? (
            <p className="text-xs text-zinc-500">No hay horas libres ese día. Puedes escribir una hora o elegir otro día.</p>
          ) : (
            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
              {slots.map((slot) => (
                <button
                  key={`${slot.professionalId}-${slot.start}`}
                  type="button"
                  onClick={() => { setStart(slot.start); clearError("start"); }}
                  className={cn(
                    "rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums transition",
                    start === slot.start
                      ? "border-[var(--tenant-primary)] bg-[var(--tenant-primary-soft)] text-[var(--tenant-primary)]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50",
                  )}
                >
                  {slot.start}
                </button>
              ))}
            </div>
          )}
          {availabilityIssue ? (
            <div className={cn("mt-2 flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px]", availabilityIssue.tone === "off" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-amber-200 bg-amber-50 text-amber-800")}>
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{availabilityIssue.message} Puedes guardarla de todos modos o elegir otra hora.</span>
            </div>
          ) : null}
        </section>

        <Input
          label="Nota (opcional)"
          value={note}
          maxLength={500}
          onChange={(e) => { setNote(toUpperText(e.target.value)); clearError("note"); }}
          placeholder="DETALLE ÚTIL PARA LA ATENCIÓN"
          error={errors.note}
        />

        {formError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>
        ) : null}
      </div>
    </Modal>
  );
}
