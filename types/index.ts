// =============================================================================
// Core Types for Car Workstation Management System
// =============================================================================

// -----------------------------------------------------------------------------
// Customer & Car Types
// -----------------------------------------------------------------------------

export interface Car {
  id: string
  name: string
  number: string  // plate number in Arabic
  model: string
  color: string
  customerId: string
  usageCount?: number
  createdAt: Date
  updatedAt: Date
}

export interface Customer {
  id: string
  name: string
  phone: string
  cars: Car[]
  usageCount: number
  createdAt: Date
  updatedAt: Date
}

export interface Company {
  id: string
  name: string
  phone?: string | null
  address?: string | null
  notes?: string | null
  usageCount: number
  balanceDue?: number
  createdAt: Date
  updatedAt: Date
}

export interface CompanyFormData {
  name: string
  phone?: string
  address?: string
  notes?: string
}

// -----------------------------------------------------------------------------
// Product / Stock Types
// -----------------------------------------------------------------------------

export type ProductUnit =
  | 'piece'
  | 'liter'
  | 'kilogram'
  | 'meter'
  | 'box'
  | 'set'

export interface ProductShelfInfo {
  id: string
  name: string
  code?: string
  locationId?: string
  locationName?: string
  sectorId?: string
  sectorName?: string
  path?: string
}

export interface Product {
  id: string
  name: string
  minPrice: number
  costPrice: number
  salePrice: number
  photos: string[]
  unit: ProductUnit
  unitValue: number
  unitAdjustable: boolean
  stock: number
  minStock: number
  barcode?: string
  description?: string
  categoryId?: string
  shelfId?: string | null
  storagePath?: string | null
  shelf?: ProductShelfInfo | null
  createdAt: Date
  updatedAt: Date
}

export interface ProductCategory {
  id: string
  name: string
  description?: string
}

// -----------------------------------------------------------------------------
// Service Types
// -----------------------------------------------------------------------------

export interface Service {
  id: string
  name: string
  price: number
  icon?: string
  photo?: string
  description?: string
  estimatedDuration?: number // in minutes
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

// -----------------------------------------------------------------------------
// Employee Types
// -----------------------------------------------------------------------------

export type EmployeePosition =
  | 'manager'
  | 'technician'
  | 'worker'
  | 'receptionist'
  | 'accountant'
  | 'cleaner'

export interface Employee {
  id: string
  name: string
  position: EmployeePosition
  phone: string
  salary: number
  photo?: string
  hireDate: Date
  isActive: boolean
  branchId?: string | null
  branch?: { id: string; name: string } | null
  createdAt: Date
  updatedAt: Date
}

// -----------------------------------------------------------------------------
// User & Permission Types
// -----------------------------------------------------------------------------

export type Permission =
  | 'CUSTOMERS_READ'
  | 'CUSTOMERS_WRITE'
  | 'COMPANIES_READ'
  | 'COMPANIES_WRITE'
  | 'PRODUCTS_READ'
  | 'PRODUCTS_WRITE'
  | 'SERVICES_READ'
  | 'SERVICES_WRITE'
  | 'EMPLOYEES_READ'
  | 'EMPLOYEES_WRITE'
  | 'USERS_READ'
  | 'USERS_WRITE'
  | 'ROLES_READ'
  | 'ROLES_WRITE'
  | 'SETTINGS_READ'
  | 'SETTINGS_WRITE'
  | 'INVOICES_READ'
  | 'INVOICES_WRITE'
  | 'ACCOUNTING_READ'
  | 'ACCOUNTING_WRITE'
  | 'ACCOUNTING_POST'
  | 'ACCOUNTING_CLOSE'
  | 'EXPENSES_READ'
  | 'EXPENSES_WRITE'
  | 'PAYROLL_READ'
  | 'PAYROLL_WRITE'
  | 'FINANCIAL_REPORTS_READ'

export interface Role {
  id: string
  name: string
  permissions: Permission[]
  createdAt: Date
  updatedAt: Date
}

export type UserPosition = 'admin' | 'manager' | 'cashier' | 'accountant' | 'receptionist' | 'viewer'

export interface User {
  id: string
  name: string
  phone: string
  position: UserPosition
  roleId: string | null
  role?: Role
  branchId?: string | null
  branch?: { id: string; name: string } | null
  isActive: boolean
  lastLogin?: Date | null
  createdAt: Date
  updatedAt: Date
}

// -----------------------------------------------------------------------------
// Authentication Types
// -----------------------------------------------------------------------------

export interface AuthUser {
  id: string
  name: string
  phone: string
  position: UserPosition
  role?: string
  permissions: string[]
}

export interface OTPRequest {
  phone: string
  code?: string
}

export interface AuthState {
  user: AuthUser | null
  isAuthenticated: boolean
  isLoading: boolean
}

// -----------------------------------------------------------------------------
// API Response Types
// -----------------------------------------------------------------------------

export interface ApiResponse<T> {
  data: T
  success: boolean
  message?: string
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

// -----------------------------------------------------------------------------
// Form Types
// -----------------------------------------------------------------------------

export interface CustomerFormData {
  name: string
  phone: string
  cars: Omit<Car, 'id' | 'customerId' | 'createdAt' | 'updatedAt'>[]
}

export interface ProductFormData {
  name: string
  minPrice: number
  costPrice: number
  salePrice: number
  photos: string[]
  unit: ProductUnit
  unitValue: number
  unitAdjustable: boolean
  stock: number
  minStock: number
  barcode?: string
  description?: string
  categoryId?: string
  shelfId?: string | null
}

export interface WarehouseShelf {
  id: string
  locationId: string
  name: string
  code?: string
  capacity?: number
  notes?: string
  sortOrder: number
  isActive: boolean
  productsCount?: number
  sectorId?: string
  sectorName?: string
  locationName?: string
  path?: string
  createdAt: string
  updatedAt: string
}

export interface WarehouseLocation {
  id: string
  sectorId: string
  name: string
  code?: string
  notes?: string
  sortOrder: number
  isActive: boolean
  shelvesCount?: number
  shelves: WarehouseShelf[]
  createdAt: string
  updatedAt: string
}

export interface WarehouseSector {
  id: string
  name: string
  code?: string
  notes?: string
  sortOrder: number
  isActive: boolean
  locationsCount?: number
  locations: WarehouseLocation[]
  createdAt: string
  updatedAt: string
}

export interface ServiceFormData {
  name: string
  price: number
  icon?: string
  photo?: string
  description?: string
  estimatedDuration?: number
  isActive: boolean
}

export interface EmployeeFormData {
  name: string
  position: EmployeePosition
  phone: string
  salary: number
  photo?: string
  hireDate: Date
  isActive: boolean
  branchId?: string
}

export interface UserFormData {
  name: string
  phone: string
  password?: string
  position: UserPosition
  roleId: string | null
  isActive: boolean
  branchId?: string
}

// -----------------------------------------------------------------------------
// Invoice Types
// -----------------------------------------------------------------------------

export type InvoiceStatus = 'PENDING' | 'IN_SERVICE' | 'COMPLETED' | 'CANCELLED'
export type PaymentMethod = 'CASH' | 'CARD' | 'TRANSFER' | 'CREDIT'

export interface InvoiceProduct {
  id: string
  productId: string
  quantity: number
  unitPrice: number
  minPrice: number
  total: number
  unitCost?: number
  costTotal?: number
  costSource?: "WEIGHTED_AVERAGE" | "ESTIMATED" | "MANUAL"
  product: {
    id: string
    name: string
    unit: string
    unitValue: number
    unitAdjustable: boolean
    photos: string[]
  }
}

export interface InvoiceService {
  id: string
  serviceId: string
  price: number
  minPrice: number
  service: {
    id: string
    name: string
  }
}

export interface Invoice {
  id: string
  invoiceNumber: string
  customerId?: string | null
  carId?: string | null
  companyId?: string | null
  assignedEmployeeId?: string | null
  totalPrice: number
  minPrice: number
  finalPrice: number
  paymentMethod?: PaymentMethod
  paidAmount?: number
  returnedAmount?: number
  deliveryCode?: string | null
  deliveredAt?: string | null
  notes?: string
  status: InvoiceStatus
  customer?: {
    id: string
    name: string
    phone: string
  } | null
  company?: {
    id: string
    name: string
    phone?: string | null
  } | null
  car?: {
    id: string
    name: string
    number: string
    model: string
    color: string
  } | null
  assignedEmployee?: {
    id: string
    name: string
    position: string
  } | null
  products: InvoiceProduct[]
  services: InvoiceService[]
  createdAt: Date
  updatedAt: Date
}

export interface InvoiceFormProduct {
  productId: string
  productName: string
  productPhoto?: string
  quantity: number
  unitPrice: number
  minPrice: number
  unit: string
  unitValue: number
  unitAdjustable: boolean
  originalUnitValue: number
  originalPrice: number
  originalMinPrice: number
}

export interface InvoiceFormService {
  serviceId: string
  serviceName: string
  price: number
  minPrice: number
}

export interface InvoiceFormData {
  customerId: string
  carId: string
  products: { productId: string; quantity: number; unitPrice: number }[]
  services: { serviceId: string; price: number }[]
  finalPrice: number
  notes?: string
}

// -----------------------------------------------------------------------------
// Vehicle Service Events
// -----------------------------------------------------------------------------

export type VehicleServiceEventType =
  | 'OIL_CHANGE'
  | 'REPAIR'
  | 'PARTS_REPLACEMENT'
  | 'INSPECTION'
  | 'GENERAL_SERVICE'
  | 'OTHER'

export interface VehicleServiceEvent {
  id: string
  carId: string
  userId: string | null
  invoiceId: string | null
  type: VehicleServiceEventType
  title: string
  mileage: number | null
  notes: string | null
  createdAt: string
  user?: { id: string; name: string; phone: string } | null
  invoice?: { id: string; invoiceNumber: string } | null
}

export interface CreateVehicleServiceEventData {
  carId: string
  type: VehicleServiceEventType
  title: string
  mileage?: number
  notes?: string
}

// -----------------------------------------------------------------------------
// Vehicle Maintenance (Next Service Engine)
// -----------------------------------------------------------------------------

export type MaintenanceUrgency = 'overdue' | 'due_soon' | 'ok' | 'unknown'
export type MaintenanceFilter = 'overdue' | 'week' | 'month'

export interface VehicleMaintenance {
  id: string
  carId: string
  lastServiceDate: string | null
  lastServiceMileage: number | null
  currentMileage: number | null
  oilIntervalKm: number
  oilIntervalDays: number
  nextServiceDate: string | null
  nextServiceMileage: number | null
  urgency: MaintenanceUrgency
  daysRemaining: number | null
  kmRemaining: number | null
  car?: {
    id: string
    name: string
    number: string
    model: string
    color: string
  }
  customer?: {
    id: string
    name: string
    phone: string
  }
}

export interface UpdateMaintenanceRulesData {
  oilIntervalKm?: number
  oilIntervalDays?: number
  currentMileage?: number
}

// -----------------------------------------------------------------------------
// Notifications
// -----------------------------------------------------------------------------

export type NotificationType =
  | 'MAINTENANCE_OVERDUE'
  | 'MAINTENANCE_DUE_SOON'
  | 'CAR_RECEIVED'
  | 'CAR_READY'

export interface AppNotification {
  id: string
  type: NotificationType
  title: string
  message: string
  carId: string | null
  readAt: string | null
  createdAt: string
  car?: {
    id: string
    name: string
    number: string
    model: string
    customer?: { id: string; name: string; phone: string }
  }
}

// -----------------------------------------------------------------------------
// Workspace/Settings Types
// -----------------------------------------------------------------------------

export interface WorkspaceSettings {
  id: string
  name: string
  subdomain: string
  logo: string | null
  countryCode: string
  plan: string
  status: string
  createdAt: Date
  updatedAt: Date
}

export interface CountryConfig {
  prefix: string
  name: string
  nameAr: string
  flag: string
  example: string
}

// -----------------------------------------------------------------------------
// Warehouse & Purchasing Types (World-Class Inventory ERP)
// -----------------------------------------------------------------------------

export interface ProductExtendedMeta {
  productId: string
  category?: string
  brand?: string
  originCountry?: string
  storageLocation?: string
  leadTimeDays?: number
  reorderQty?: number
  preferredSupplierId?: string
  alternativeProductIds?: string[]
  lastRestockedAt?: string
  updatedAt: string
}

export type SupplierPaymentTerms = 'CASH' | 'NET_15' | 'NET_30' | 'NET_60'
export type SupplierCategory = 'oils' | 'filters' | 'parts' | 'chemicals' | 'general'

export interface Supplier {
  id: string
  name: string
  contactName?: string
  phone: string
  whatsapp?: string
  email?: string
  address?: string
  category: SupplierCategory
  paymentTerms: SupplierPaymentTerms
  leadTimeDays: number
  rating: number
  onTimeRate: number
  qualityScore: number
  notes?: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface SupplierFormData {
  name: string
  contactName?: string
  phone: string
  whatsapp?: string
  email?: string
  address?: string
  category: SupplierCategory
  paymentTerms: SupplierPaymentTerms
  leadTimeDays: number
  rating: number
  onTimeRate: number
  qualityScore: number
  notes?: string
  isActive: boolean
}

export interface SupplierProductPrice {
  id: string
  supplierId: string
  productId: string
  unitCost: number
  minOrderQty: number
  leadTimeDays: number
  notes?: string
  updatedAt: string
}

export type PurchaseOrderStage =
  | 'REQUEST'
  | 'APPROVED'
  | 'SENT'
  | 'CONFIRMED'
  | 'IN_TRANSIT'
  | 'PARTIAL'
  | 'RECEIVED'
  | 'CANCELLED'

export type PurchaseOrderPaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID'

export interface PurchaseOrderItem {
  productId: string
  productName: string
  barcode?: string
  unit: ProductUnit
  orderedQty: number
  receivedQty: number
  unitCost: number
  totalCost: number
}

export interface PurchaseOrderEvent {
  id: string
  stage: PurchaseOrderStage
  actorName: string
  actorRole: 'WAREHOUSE' | 'MANAGEMENT' | 'SUPPLIER' | 'SYSTEM'
  note: string
  createdAt: string
}

export interface PurchaseOrder {
  id: string
  poNumber: string
  stage: PurchaseOrderStage
  supplierId: string
  supplierName: string
  supplierPhone: string
  branchId?: string | null
  requestedBy: string
  approvedBy?: string
  expectedDeliveryDate?: string
  sentVia?: 'WHATSAPP' | 'MANUAL' | 'PDF'
  items: PurchaseOrderItem[]
  subtotal: number
  discount: number
  totalAmount: number
  paidAmount: number
  paymentStatus: PurchaseOrderPaymentStatus
  notes?: string
  timeline: PurchaseOrderEvent[]
  createdAt: string
  updatedAt: string
}

export interface SupplierPayment {
  id: string
  supplierId: string
  purchaseOrderId?: string
  poNumber?: string
  amount: number
  method: 'CASH' | 'TRANSFER' | 'CARD' | 'CHECK'
  reference?: string
  notes?: string
  paidBy: string
  paidAt: string
}

export type StockMovementType =
  | 'IN_PURCHASE'
  | 'OUT_SALE'
  | 'ADJUST_COUNT'
  | 'ADJUST_MANUAL'
  | 'DAMAGE'
  | 'RETURN_IN'
  | 'TRANSFER'

export interface StockMovement {
  id: string
  productId: string
  productName: string
  barcode?: string
  type: StockMovementType
  qtyDelta: number
  previousStock: number
  newStock: number
  unitCost: number
  referenceType?: 'PO' | 'INVOICE' | 'COUNT' | 'MANUAL'
  referenceId?: string
  referenceLabel?: string
  location?: string
  notes?: string
  performedBy: string
  createdAt: string
}

export type StockCountType = 'PERIODIC' | 'SURPRISE' | 'CYCLE'
export type StockCountStatus = 'DRAFT' | 'COMPLETED'

export interface StockCountItem {
  productId: string
  productName: string
  barcode?: string
  unit: ProductUnit
  storageLocation?: string
  systemStock: number
  countedStock: number
  variance: number
  unitCost: number
  varianceValue: number
  reason?: string
}

export interface StockCount {
  id: string
  countNumber: string
  type: StockCountType
  status: StockCountStatus
  performedBy: string
  notes?: string
  items: StockCountItem[]
  totalVarianceValue: number
  createdAt: string
  completedAt?: string
}
