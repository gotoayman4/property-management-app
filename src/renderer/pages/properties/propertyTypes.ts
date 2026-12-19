/** Shared property and country shapes for the properties list and form. */

export interface Property {
  id: number
  code: string
  name: string
  type: 'apartment' | 'shop'
  country: string
  currency: string
  address?: string | null
  area_sqm?: number | null
  status: 'vacant' | 'rented' | 'maintenance'
  monthly_rent_default: number
  notes?: string | null
}

export interface Country {
  id: number
  code: string
  name: string
  default_currency: string
  is_active: number
}
