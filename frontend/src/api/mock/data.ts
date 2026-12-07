export function getTenantData<T>(map: Record<string, T>, tenantId: string, fallback: string = "barberia-elite"): T {
  return map[tenantId] ?? map[fallback] ?? Object.values(map)[0] as T;
}
