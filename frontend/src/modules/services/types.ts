export interface ServiceItem {
  id: string;
  name: string;
  category: string;
  durationMin: number;
  priceMxn: number;
  active: boolean;
  description?: string;
}
