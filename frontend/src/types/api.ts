// Shapes mirror the DRF serializers in backend/apps/*/serializers.py.
// Decimal fields arrive as strings (e.g. "12.50") and are kept that way.

export type Role = 'SUPER_ADMIN' | 'BRANCH_ADMIN' | 'STAFF'

export interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface TokenPair {
  access: string
  refresh: string
}

export interface User {
  id: number
  username: string
  email: string
  first_name: string
  last_name: string
  role: Role
  branch: number | null
  branch_name: string | null
  is_active: boolean
  date_joined: string
}

export interface UserPayload {
  username?: string
  email?: string
  first_name?: string
  last_name?: string
  role?: Role
  branch?: number | null
  is_active?: boolean
  password?: string
}

export interface Branch {
  id: number
  name: string
  code: string
  address: string
  contact_number: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export type BranchPayload = Partial<Pick<Branch, 'name' | 'code' | 'address' | 'contact_number' | 'is_active'>>

export interface Category {
  id: number
  name: string
  description: string
  created_at: string
}

export interface Medicine {
  id: number
  name: string
  generic_name: string
  category: number
  category_name: string
  description: string
  manufacturer: string
  selling_price: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export type MedicinePayload = Partial<
  Pick<Medicine, 'name' | 'generic_name' | 'category' | 'description' | 'manufacturer' | 'selling_price' | 'is_active'>
>

export interface Batch {
  id: number
  medicine: number
  medicine_name: string
  branch: number
  branch_code: string
  batch_number: string
  expiry_date: string
  quantity: number
  purchase_price: string | null
  selling_price: string | null
  unit_price: string
  is_expired: boolean
  created_at: string
  updated_at: string
}

export interface StockInPayload {
  branch?: number
  medicine: number
  batch_number: string
  expiry_date: string
  quantity: number
  purchase_price?: string
  selling_price?: string
  remarks?: string
}

export interface StockAdjustmentPayload {
  batch: number
  quantity_change: number
  remarks: string
}

export type MovementType = 'IN' | 'OUT' | 'ADJUSTMENT'

export interface StockMovement {
  id: number
  branch: number
  medicine: number
  medicine_name: string
  batch: number
  batch_number: string
  movement_type: MovementType
  quantity: number
  previous_quantity: number
  new_quantity: number
  sale: number | null
  invoice_number: string | null
  performed_by: number
  performed_by_username: string
  remarks: string
  created_at: string
}

export interface SaleItem {
  id: number
  medicine: number
  medicine_name: string
  batch: number
  batch_number: string
  expiry_date: string
  quantity: number
  unit_price: string
  line_total: string
}

export interface Sale {
  id: number
  invoice_number: string
  branch: number
  branch_code: string
  created_by: number
  created_by_username: string
  customer_name: string
  subtotal: string
  discount: string
  total_amount: string
  items: SaleItem[]
  created_at: string
}

export interface SalePayload {
  branch?: number
  customer_name?: string
  discount?: string
  items: { medicine: number; quantity: number }[]
}

/** Query-string filters; undefined/empty values are dropped before sending. */
export type QueryParams = Record<string, string | number | boolean | undefined>
