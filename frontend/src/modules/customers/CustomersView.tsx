import { useMemo, useState, type FormEvent } from "react";
import {
  Car,
  PawPrint,
  Pencil,
  Phone,
  Plus,
  Scissors,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useAuth } from "@/hooks/useAuth";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import type { BusinessType, TenantConfig, UserRole } from "@/types/tenant";

type TenantMockKey =
  | "barberia-elite"
  | "veterinaria-petcare"
  | "taller-mecanico";

interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  lastVisit: string;
  visitsCount: number;
  primaryItemField: string;
  secondaryItemField: string;
}

interface TenantFieldConfig {
  primaryFieldLabel: string;
  primaryFieldPlaceholder: string;
  secondaryFieldLabel: string;
  secondaryFieldPlaceholder: string;
  secondaryRequired: boolean;
  namePlaceholder: string;
  phonePlaceholder: string;
}

const TENANT_FIELD_CONFIGS: Record<TenantMockKey, TenantFieldConfig> = {
  "barberia-elite": {
    primaryFieldLabel: "Corte o estilo preferido",
    primaryFieldPlaceholder: "Ej. Fade clásico",
    secondaryFieldLabel: "Detalle o acabado (opcional)",
    secondaryFieldPlaceholder: "Ej. Perfilado con navaja",
    secondaryRequired: false,
    namePlaceholder: "Ej. Mateo Hernández",
    phonePlaceholder: "Ej. 55 4821 9034",
  },
  "veterinaria-petcare": {
    primaryFieldLabel: "Nombre de la mascota",
    primaryFieldPlaceholder: "Ej. Toby",
    secondaryFieldLabel: "Especie y raza",
    secondaryFieldPlaceholder: "Ej. Perro Pug",
    secondaryRequired: true,
    namePlaceholder: "Ej. Sofía Ramírez",
    phonePlaceholder: "Ej. 55 3910 4421",
  },
  "taller-mecanico": {
    primaryFieldLabel: "Marca y modelo del vehículo",
    primaryFieldPlaceholder: "Ej. Nissan Versa",
    secondaryFieldLabel: "Placas",
    secondaryFieldPlaceholder: "Ej. ABC-123",
    secondaryRequired: true,
    namePlaceholder: "Ej. Roberto Navarro",
    phonePlaceholder: "Ej. 55 7102 8854",
  },
};

const INITIAL_MOCK_CUSTOMERS: Record<TenantMockKey, CustomerRecord[]> = {
  "barberia-elite": [
    {
      id: "cust-barb-1",
      name: "Mateo Hernández",
      phone: "55 4821 9034",
      lastVisit: "05 Dic 2026",
      visitsCount: 8,
      primaryItemField: "Fade clásico",
      secondaryItemField: "Navaja y toalla caliente",
    },
    {
      id: "cust-barb-2",
      name: "Sebastián Cruz",
      phone: "55 6190 2311",
      lastVisit: "02 Dic 2026",
      visitsCount: 5,
      primaryItemField: "Crop texturizado",
      secondaryItemField: "",
    },
    {
      id: "cust-barb-3",
      name: "Luis Fernando Ortiz",
      phone: "55 2944 7810",
      lastVisit: "28 Nov 2026",
      visitsCount: 12,
      primaryItemField: "Ritual de barba",
      secondaryItemField: "Aceite de cedro",
    },
    {
      id: "cust-barb-4",
      name: "Gabriel Vázquez",
      phone: "55 8301 5529",
      lastVisit: "21 Nov 2026",
      visitsCount: 3,
      primaryItemField: "Mullet moderno",
      secondaryItemField: "",
    },
  ],
  "veterinaria-petcare": [
    {
      id: "cust-vet-1",
      name: "Sofía Ramírez",
      phone: "55 3910 4421",
      lastVisit: "04 Dic 2026",
      visitsCount: 6,
      primaryItemField: "Toby",
      secondaryItemField: "Perro Pug",
    },
    {
      id: "cust-vet-2",
      name: "Alejandro Vega",
      phone: "55 5012 9983",
      lastVisit: "01 Dic 2026",
      visitsCount: 4,
      primaryItemField: "Luna",
      secondaryItemField: "Gato Siamés",
    },
    {
      id: "cust-vet-3",
      name: "Mariana Castro",
      phone: "55 7743 1209",
      lastVisit: "26 Nov 2026",
      visitsCount: 9,
      primaryItemField: "Max",
      secondaryItemField: "Golden Retriever",
    },
    {
      id: "cust-vet-4",
      name: "Jorge Luis Soto",
      phone: "55 6489 3310",
      lastVisit: "19 Nov 2026",
      visitsCount: 2,
      primaryItemField: "Kira",
      secondaryItemField: "Husky Siberiano",
    },
  ],
  "taller-mecanico": [
    {
      id: "cust-tall-1",
      name: "Roberto Navarro",
      phone: "55 7102 8854",
      lastVisit: "05 Dic 2026",
      visitsCount: 7,
      primaryItemField: "Nissan Versa",
      secondaryItemField: "ABC-123",
    },
    {
      id: "cust-tall-2",
      name: "Patricia Jiménez",
      phone: "55 9234 1108",
      lastVisit: "30 Nov 2026",
      visitsCount: 4,
      primaryItemField: "Volkswagen Jetta",
      secondaryItemField: "XYZ-987",
    },
    {
      id: "cust-tall-3",
      name: "Carlos Mendoza",
      phone: "55 4189 6720",
      lastVisit: "24 Nov 2026",
      visitsCount: 5,
      primaryItemField: "Chevrolet Aveo",
      secondaryItemField: "MNO-456",
    },
    {
      id: "cust-tall-4",
      name: "Laura Campos",
      phone: "55 8850 3491",
      lastVisit: "15 Nov 2026",
      visitsCount: 3,
      primaryItemField: "Mazda 3",
      secondaryItemField: "PQR-321",
    },
  ],
};

function resolveTenantMockKey(tenant: TenantConfig | null): TenantMockKey {
  const id = (tenant?.tenant_id ?? tenant?.slug ?? "").toLowerCase();
  if (id.includes("veterinaria") || tenant?.business_type === "veterinary") {
    return "veterinaria-petcare";
  }
  if (id.includes("taller") || tenant?.business_type === "auto_repair") {
    return "taller-mecanico";
  }
  return "barberia-elite";
}

function formatPolymorphicMetadata(
  record: CustomerRecord,
  tenantKey: TenantMockKey,
): string {
  const primary = record.primaryItemField.trim();
  const secondary = record.secondaryItemField.trim();

  if (tenantKey === "barberia-elite") {
    return primary;
  }

  return secondary ? `${primary} - ${secondary}` : primary;
}

function renderBusinessIcon(businessType: BusinessType | undefined) {
  switch (businessType) {
    case "veterinary":
      return <PawPrint className="h-3.5 w-3.5 text-emerald-700" />;
    case "auto_repair":
      return <Car className="h-3.5 w-3.5 text-amber-700" />;
    default:
      return <Scissors className="h-3.5 w-3.5 text-slate-600" />;
  }
}

export default function CustomersView() {
  const { tenant } = useTenant();
  const { user } = useAuth();
  const label = useDynamicLabel();

  const tenantKey = resolveTenantMockKey(tenant);
  const fieldConfig = TENANT_FIELD_CONFIGS[tenantKey];

  const customerLabel = label("customer", "Cliente");
  const customersLabel = label("customers", "Clientes");
  const itemLabel = label("item", "Registro");

  const currentRole: UserRole = user?.role ?? "admin";
  const roleActions = tenant?.role_permissions?.[currentRole]?.actions;

  const canCreate = useMemo(() => {
    if (currentRole === "customer") {
      return false;
    }
    if (!roleActions) {
      return true;
    }
    return roleActions.includes("create") || roleActions.includes("manage");
  }, [currentRole, roleActions]);

  const canUpdate = useMemo(() => {
    if (currentRole === "customer") {
      return false;
    }
    if (!roleActions) {
      return true;
    }
    return roleActions.includes("update") || roleActions.includes("manage");
  }, [currentRole, roleActions]);

  const [recordsByTenant, setRecordsByTenant] = useState<
    Record<TenantMockKey, CustomerRecord[]>
  >(INITIAL_MOCK_CUSTOMERS);

  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CustomerRecord | null>(
    null,
  );

  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formLastVisit, setFormLastVisit] = useState("");
  const [formPrimaryItem, setFormPrimaryItem] = useState("");
  const [formSecondaryItem, setFormSecondaryItem] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const tenantRecords = recordsByTenant[tenantKey] ?? [];

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return tenantRecords;
    }

    return tenantRecords.filter((record) => {
      const metadataText = formatPolymorphicMetadata(
        record,
        tenantKey,
      ).toLowerCase();
      return (
        record.name.toLowerCase().includes(query) ||
        record.phone.toLowerCase().includes(query) ||
        metadataText.includes(query)
      );
    });
  }, [tenantRecords, searchQuery, tenantKey]);

  const openCreateModal = () => {
    setEditingRecord(null);
    setFormName("");
    setFormPhone("");
    setFormLastVisit("06 Dic 2026");
    setFormPrimaryItem("");
    setFormSecondaryItem("");
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (record: CustomerRecord) => {
    setEditingRecord(record);
    setFormName(record.name);
    setFormPhone(record.phone);
    setFormLastVisit(record.lastVisit);
    setFormPrimaryItem(record.primaryItemField);
    setFormSecondaryItem(record.secondaryItemField);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSaveRecord = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const cleanName = formName.trim();
    const cleanPhone = formPhone.trim();
    const cleanPrimary = formPrimaryItem.trim();
    const cleanSecondary = formSecondaryItem.trim();
    const cleanLastVisit = formLastVisit.trim() || "06 Dic 2026";

    if (!cleanName || !cleanPhone || !cleanPrimary) {
      setFormError(
        `Completa el nombre, teléfono y ${fieldConfig.primaryFieldLabel.toLowerCase()}.`,
      );
      return;
    }

    if (fieldConfig.secondaryRequired && !cleanSecondary) {
      setFormError(
        `El campo "${fieldConfig.secondaryFieldLabel}" es obligatorio para este giro.`,
      );
      return;
    }

    if (editingRecord) {
      setRecordsByTenant((prev) => ({
        ...prev,
        [tenantKey]: (prev[tenantKey] ?? []).map((item) =>
          item.id === editingRecord.id
            ? {
                ...item,
                name: cleanName,
                phone: cleanPhone,
                lastVisit: cleanLastVisit,
                primaryItemField: cleanPrimary,
                secondaryItemField: cleanSecondary,
              }
            : item,
        ),
      }));
    } else {
      const newRecord: CustomerRecord = {
        id: `${tenantKey}-cust-${Date.now()}`,
        name: cleanName,
        phone: cleanPhone,
        lastVisit: cleanLastVisit,
        visitsCount: 1,
        primaryItemField: cleanPrimary,
        secondaryItemField: cleanSecondary,
      };

      setRecordsByTenant((prev) => ({
        ...prev,
        [tenantKey]: [newRecord, ...(prev[tenantKey] ?? [])],
      }));
    }

    setIsModalOpen(false);
  };

  const columns = useMemo<DataTableColumn<CustomerRecord>[]>(() => {
    const baseColumns: DataTableColumn<CustomerRecord>[] = [
      {
        key: "name",
        header: "Nombre",
        render: (row) => (
          <div>
            <p className="font-semibold text-slate-900">{row.name}</p>
            <p className="text-xs text-slate-500">
              {row.visitsCount}{" "}
              {row.visitsCount === 1 ? "visita registrada" : "visitas registradas"}
            </p>
          </div>
        ),
      },
      {
        key: "phone",
        header: "Teléfono",
        render: (row) => (
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <Phone className="h-3.5 w-3.5 text-slate-400" />
            {row.phone}
          </span>
        ),
      },
      {
        key: "lastVisit",
        header: "Última visita",
        render: (row) => (
          <Badge tone="neutral">{row.lastVisit}</Badge>
        ),
      },
      {
        key: "dynamicItem",
        header: itemLabel,
        render: (row) => {
          const formattedValue = formatPolymorphicMetadata(row, tenantKey);
          return (
            <div className="space-y-0.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
                {renderBusinessIcon(tenant?.business_type)}
                {formattedValue}
              </span>
              {tenantKey === "barberia-elite" && row.secondaryItemField ? (
                <p className="pl-1 text-xs text-slate-500">
                  {row.secondaryItemField}
                </p>
              ) : null}
            </div>
          );
        },
      },
    ];

    if (canUpdate) {
      baseColumns.push({
        key: "actions",
        header: "Acciones",
        align: "right",
        render: (row) => (
          <Button
            size="sm"
            variant="outline"
            leftIcon={<Pencil className="h-3.5 w-3.5" />}
            onClick={() => openEditModal(row)}
          >
            Editar
          </Button>
        ),
      });
    }

    return baseColumns;
  }, [itemLabel, tenantKey, tenant?.business_type, canUpdate]);

  return (
    <div className="space-y-6">
      {/* Barra superior con buscador y botón de registro */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Directorio de {customersLabel}</CardTitle>
            <CardDescription>
              Consulta y administra cada {customerLabel.toLowerCase()} junto con
              la información de su {itemLabel.toLowerCase()}.
            </CardDescription>
          </div>
          {canCreate ? (
            <Button
              onClick={openCreateModal}
              leftIcon={<Plus className="h-4 w-4" />}
              className="w-full sm:w-auto"
            >
              Nuevo {customerLabel}
            </Button>
          ) : null}
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="w-full sm:max-w-md">
              <Input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={`Buscar ${customerLabel.toLowerCase()} por nombre, teléfono o ${itemLabel.toLowerCase()}...`}
                leadingIcon={<Search className="h-4 w-4" />}
                aria-label={`Buscar ${customersLabel}`}
              />
            </div>
            <p className="text-xs font-medium text-slate-500">
              Mostrando {filteredRecords.length} de {tenantRecords.length}{" "}
              {customersLabel.toLowerCase()}
            </p>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200/80">
            <DataTable
              columns={columns}
              data={filteredRecords}
              getRowId={(row) => row.id}
              emptyMessage={`No se encontraron ${customersLabel.toLowerCase()} que coincidan con "${searchQuery}".`}
            />
          </div>
        </CardContent>
      </Card>

      {/* Modal polimórfico para registrar o editar */}
      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          editingRecord
            ? `Editar ${customerLabel}`
            : `Registrar ${customerLabel}`
        }
        description={`Completa los datos generales y la información de ${itemLabel.toLowerCase()} para ${tenant?.name ?? "este negocio"}.`}
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" form="polymorphic-customer-form">
              {editingRecord
                ? "Guardar cambios"
                : `Guardar ${customerLabel}`}
            </Button>
          </>
        }
      >
        <form
          id="polymorphic-customer-form"
          onSubmit={handleSaveRecord}
          className="space-y-4"
        >
          <Input
            label={`Nombre del ${customerLabel}`}
            placeholder={fieldConfig.namePlaceholder}
            required
            value={formName}
            onChange={(event) => setFormName(event.target.value)}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Teléfono"
              type="tel"
              placeholder={fieldConfig.phonePlaceholder}
              required
              value={formPhone}
              onChange={(event) => setFormPhone(event.target.value)}
            />

            <Input
              label="Última visita"
              placeholder="Ej. 06 Dic 2026"
              value={formLastVisit}
              onChange={(event) => setFormLastVisit(event.target.value)}
            />
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Datos de {itemLabel}
            </p>

            <Input
              label={fieldConfig.primaryFieldLabel}
              placeholder={fieldConfig.primaryFieldPlaceholder}
              required
              value={formPrimaryItem}
              onChange={(event) => setFormPrimaryItem(event.target.value)}
            />

            <Input
              label={fieldConfig.secondaryFieldLabel}
              placeholder={fieldConfig.secondaryFieldPlaceholder}
              required={fieldConfig.secondaryRequired}
              value={formSecondaryItem}
              onChange={(event) => setFormSecondaryItem(event.target.value)}
            />
          </div>

          {formError ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </p>
          ) : null}
        </form>
      </Modal>
    </div>
  );
}