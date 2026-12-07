export type StaffAvailabilityStatus = "available" | "break" | "off";

export interface StaffAvailability {
  id: string;
  name: string;
  roleLabel: string;
  activeDays: number[]; // 0=Dom ... 6=Sab
  start: string; // HH:mm
  end: string; // HH:mm
  status: StaffAvailabilityStatus;
}

export const STAFF_STATUS_LABELS: Record<StaffAvailabilityStatus, string> = {
  available: "Disponible",
  break: "Descansando",
  off: "No disponible",
};
