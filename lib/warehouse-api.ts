import apiClient, { getTenantId } from "@/lib/api";
import { getSelectedBranchId, ALL_BRANCHES } from "@/lib/branch";
import type {
  Product,
  ProductExtendedMeta,
  PurchaseOrder,
  PurchaseOrderEvent,
  PurchaseOrderStage,
  StockCount,
  StockCountItem,
  StockCountType,
  StockMovement,
  StockMovementType,
  Supplier,
  SupplierFormData,
  SupplierPayment,
  SupplierProductPrice,
  WarehouseLocation,
  WarehouseSector,
  WarehouseShelf,
} from "@/types";

export const WAREHOUSE_UPDATED_EVENT = "warshtech_warehouse_updated";

function storageScope(): string {
  const tenantId = getTenantId() || "default";
  const branchId = getSelectedBranchId() || ALL_BRANCHES;
  return `${tenantId}_${branchId}`;
}

function storageKey(slice: string): string {
  return `warshtech_wh_${storageScope()}_${slice}`;
}

function readSlice<T>(slice: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(storageKey(slice));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeSlice<T>(slice: string, value: T): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(storageKey(slice), JSON.stringify(value));
  window.dispatchEvent(
    new CustomEvent(WAREHOUSE_UPDATED_EVENT, { detail: { slice } }),
  );
}

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function emitWarehouseUpdated(slice: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(WAREHOUSE_UPDATED_EVENT, { detail: { slice } }),
  );
}

// -----------------------------------------------------------------------------
// Extended Product Metadata (still local — lightweight)
// -----------------------------------------------------------------------------

export function getProductMetaMap(): Record<string, ProductExtendedMeta> {
  return readSlice<Record<string, ProductExtendedMeta>>("product_meta", {});
}

export function saveProductMeta(
  productId: string,
  meta: Omit<ProductExtendedMeta, "productId" | "updatedAt">,
): ProductExtendedMeta {
  const map = getProductMetaMap();
  const next: ProductExtendedMeta = {
    ...map[productId],
    ...meta,
    productId,
    updatedAt: new Date().toISOString(),
  };
  map[productId] = next;
  writeSlice("product_meta", map);
  return next;
}

// -----------------------------------------------------------------------------
// Suppliers (server)
// -----------------------------------------------------------------------------

export async function getSuppliers(): Promise<Supplier[]> {
  const data = await apiClient.get<Supplier[]>("/warehouse/suppliers");
  return Array.isArray(data) ? data : [];
}

export async function saveSupplier(
  data: SupplierFormData,
  existingId?: string,
): Promise<Supplier> {
  const saved = existingId
    ? await apiClient.patch<Supplier>(
        `/warehouse/suppliers/${encodeURIComponent(existingId)}`,
        data,
      )
    : await apiClient.post<Supplier>("/warehouse/suppliers", data);
  emitWarehouseUpdated("suppliers");
  return saved;
}

export async function deleteSupplier(id: string): Promise<void> {
  await apiClient.delete(`/warehouse/suppliers/${encodeURIComponent(id)}`);
  emitWarehouseUpdated("suppliers");
}

// -----------------------------------------------------------------------------
// Supplier prices (server)
// -----------------------------------------------------------------------------

export async function getSupplierPrices(): Promise<SupplierProductPrice[]> {
  const data = await apiClient.get<SupplierProductPrice[]>("/warehouse/prices");
  return Array.isArray(data) ? data : [];
}

/** Prefer cheapest quote for the product; falls back to first linked supplier. */
export function resolvePreferredSupplier(
  productId: string,
  prices: SupplierProductPrice[],
  suppliers: Supplier[],
): { supplier: Supplier; quote: SupplierProductPrice } | null {
  const quotes = prices.filter((p) => p.productId === productId);
  if (quotes.length === 0) return null;
  const sorted = [...quotes].sort((a, b) => a.unitCost - b.unitCost);
  for (const quote of sorted) {
    const supplier = suppliers.find((s) => s.id === quote.supplierId);
    if (supplier) return { supplier, quote };
  }
  return null;
}

export function suggestedReorderQty(product: {
  stock?: number | null;
  minStock?: number | null;
}): number {
  const stock = Number(product.stock) || 0;
  const min = Number(product.minStock) || 5;
  return Math.max(1, min * 2 - stock);
}

export async function upsertSupplierPrice(input: {
  supplierId: string;
  productId: string;
  unitCost: number;
  minOrderQty: number;
  leadTimeDays: number;
  notes?: string;
}): Promise<SupplierProductPrice> {
  const saved = await apiClient.post<SupplierProductPrice>(
    "/warehouse/prices",
    input,
  );
  emitWarehouseUpdated("supplier_prices");
  return saved;
}

export async function deleteSupplierPrice(id: string): Promise<void> {
  await apiClient.delete(`/warehouse/prices/${encodeURIComponent(id)}`);
  emitWarehouseUpdated("supplier_prices");
}

// -----------------------------------------------------------------------------
// Stock movements (server)
// -----------------------------------------------------------------------------

export async function getStockMovements(): Promise<StockMovement[]> {
  const data = await apiClient.get<StockMovement[]>(
    "/warehouse/movements?take=500",
  );
  return Array.isArray(data) ? data : [];
}

export async function appendStockMovement(
  movement: Omit<StockMovement, "id" | "createdAt"> & {
    applyToStock?: boolean;
  },
): Promise<StockMovement> {
  const res = await apiClient.post<{
    movement: StockMovement;
    product: Product;
  }>("/warehouse/movements", {
    productId: movement.productId,
    type: movement.type,
    qtyDelta: movement.qtyDelta,
    performedBy: movement.performedBy,
    location: movement.location,
    notes: movement.notes,
    applyToStock: movement.applyToStock ?? false,
  });
  emitWarehouseUpdated("stock_movements");
  return res.movement;
}

export async function recordManualStockAdjustment(input: {
  product: Product;
  type: StockMovementType;
  qtyDelta: number;
  performedBy: string;
  location?: string;
  notes?: string;
}): Promise<Product> {
  const res = await apiClient.post<{
    movement: StockMovement;
    product: Product;
  }>("/warehouse/movements", {
    productId: input.product.id,
    type: input.type,
    qtyDelta: input.qtyDelta,
    performedBy: input.performedBy,
    location: input.location,
    notes: input.notes,
    applyToStock: true,
  });
  emitWarehouseUpdated("stock_movements");
  return res.product;
}

export async function applyDeadStockClearancePrice(input: {
  product: Product;
  newSalePrice: number;
  newMinPrice: number;
}): Promise<Product> {
  const safeMin = Math.min(input.newSalePrice, Math.max(0, input.newMinPrice));
  return apiClient.patch<Product>(
    `/products/${encodeURIComponent(input.product.id)}`,
    {
      salePrice: input.newSalePrice,
      minPrice: safeMin,
    },
  );
}

// -----------------------------------------------------------------------------
// Purchase orders (server)
// -----------------------------------------------------------------------------

export async function getPurchaseOrders(): Promise<PurchaseOrder[]> {
  const data = await apiClient.get<PurchaseOrder[]>(
    "/warehouse/purchase-orders",
  );
  return Array.isArray(data) ? data : [];
}

export async function createPurchaseOrder(input: {
  supplier: Supplier;
  items: Array<{
    productId: string;
    productName: string;
    barcode?: string;
    unit: Product["unit"];
    orderedQty: number;
    unitCost: number;
  }>;
  stage?: PurchaseOrderStage;
  requestedBy: string;
  actorRole?: PurchaseOrderEvent["actorRole"];
  expectedDeliveryDate?: string;
  discount?: number;
  sentVia?: PurchaseOrder["sentVia"];
  notes?: string;
  initialNote?: string;
}): Promise<PurchaseOrder> {
  const created = await apiClient.post<PurchaseOrder>(
    "/warehouse/purchase-orders",
    {
      supplierId: input.supplier.id,
      items: input.items,
      stage: input.stage,
      requestedBy: input.requestedBy,
      actorRole: input.actorRole,
      expectedDeliveryDate: input.expectedDeliveryDate,
      discount: input.discount,
      sentVia: input.sentVia,
      notes: input.notes,
      initialNote: input.initialNote,
      branchId: getSelectedBranchId(),
    },
  );
  emitWarehouseUpdated("purchase_orders");
  return created;
}

export async function advancePurchaseOrderStage(input: {
  poId: string;
  nextStage: PurchaseOrderStage;
  actorName: string;
  actorRole: PurchaseOrderEvent["actorRole"];
  note: string;
  sentVia?: PurchaseOrder["sentVia"];
}): Promise<PurchaseOrder | null> {
  const updated = await apiClient.post<PurchaseOrder>(
    `/warehouse/purchase-orders/${encodeURIComponent(input.poId)}/advance`,
    {
      nextStage: input.nextStage,
      actorName: input.actorName,
      actorRole: input.actorRole,
      note: input.note,
      sentVia: input.sentVia,
    },
  );
  emitWarehouseUpdated("purchase_orders");
  return updated;
}

export async function addPurchaseOrderFollowUpNote(input: {
  poId: string;
  actorName: string;
  actorRole: PurchaseOrderEvent["actorRole"];
  note: string;
}): Promise<PurchaseOrder | null> {
  const updated = await apiClient.post<PurchaseOrder>(
    `/warehouse/purchase-orders/${encodeURIComponent(input.poId)}/follow-up`,
    {
      actorName: input.actorName,
      actorRole: input.actorRole,
      note: input.note,
    },
  );
  emitWarehouseUpdated("purchase_orders");
  return updated;
}

export async function receivePurchaseOrderGoods(input: {
  poId: string;
  receipts: Array<{
    productId: string;
    receiveNowQty: number;
    unitCost?: number;
  }>;
  products: Product[];
  actorName: string;
  updateCostPrice?: boolean;
  note?: string;
}): Promise<PurchaseOrder | null> {
  const updated = await apiClient.post<PurchaseOrder>(
    `/warehouse/purchase-orders/${encodeURIComponent(input.poId)}/receive`,
    {
      receipts: input.receipts,
      actorName: input.actorName,
      updateCostPrice: input.updateCostPrice,
      note: input.note,
    },
  );
  emitWarehouseUpdated("purchase_orders");
  emitWarehouseUpdated("stock_movements");
  return updated;
}

// -----------------------------------------------------------------------------
// Supplier payments (server)
// -----------------------------------------------------------------------------

export async function getSupplierPayments(): Promise<SupplierPayment[]> {
  const data = await apiClient.get<SupplierPayment[]>("/warehouse/payments");
  return Array.isArray(data) ? data : [];
}

export async function recordSupplierPayment(input: {
  supplierId: string;
  purchaseOrderId?: string;
  amount: number;
  method: SupplierPayment["method"];
  reference?: string;
  notes?: string;
  paidBy: string;
}): Promise<SupplierPayment> {
  const created = await apiClient.post<SupplierPayment>(
    "/warehouse/payments",
    input,
  );
  emitWarehouseUpdated("supplier_payments");
  emitWarehouseUpdated("purchase_orders");
  return created;
}

// -----------------------------------------------------------------------------
// Stock counts (local sessions; finalize writes stock + server movement)
// -----------------------------------------------------------------------------

export function getStockCounts(): StockCount[] {
  return readSlice<StockCount[]>("stock_counts", []);
}

export function createStockCountSession(input: {
  type: StockCountType;
  products: Product[];
  metaMap: Record<string, ProductExtendedMeta>;
  performedBy: string;
  notes?: string;
}): StockCount {
  const existing = getStockCounts();
  const countNumber = `CNT-${new Date().getFullYear()}-${String(
    existing.length + 1,
  ).padStart(4, "0")}`;

  const items: StockCountItem[] = input.products.map((p) => {
    const sys = Number(p.stock) || 0;
    const cost = Number(p.costPrice) || 0;
    return {
      productId: p.id,
      productName: p.name,
      barcode: p.barcode,
      unit: p.unit,
      storageLocation: input.metaMap[p.id]?.storageLocation,
      systemStock: sys,
      countedStock: sys,
      variance: 0,
      unitCost: cost,
      varianceValue: 0,
    };
  });

  const session: StockCount = {
    id: createId("cnt"),
    countNumber,
    type: input.type,
    status: "DRAFT",
    performedBy: input.performedBy,
    notes: input.notes,
    items,
    totalVarianceValue: 0,
    createdAt: new Date().toISOString(),
  };

  writeSlice("stock_counts", [session, ...existing]);
  return session;
}

export function updateStockCountSessionItems(
  countId: string,
  items: StockCountItem[],
): StockCount | null {
  const list = getStockCounts();
  const idx = list.findIndex((c) => c.id === countId);
  if (idx < 0) return null;

  const normalized = items.map((it) => {
    const variance = it.countedStock - it.systemStock;
    return {
      ...it,
      variance,
      varianceValue: variance * it.unitCost,
    };
  });

  const totalVarianceValue = normalized.reduce(
    (s, it) => s + it.varianceValue,
    0,
  );

  const updated: StockCount = {
    ...list[idx],
    items: normalized,
    totalVarianceValue,
  };
  list[idx] = updated;
  writeSlice("stock_counts", list);
  return updated;
}

// -----------------------------------------------------------------------------
// Storage hierarchy API (Sector → Location → Shelf)
// -----------------------------------------------------------------------------

export async function getStorageTree(): Promise<WarehouseSector[]> {
  return apiClient.get<WarehouseSector[]>("/warehouse/storage");
}

export async function getWarehouseShelves(): Promise<WarehouseShelf[]> {
  return apiClient.get<WarehouseShelf[]>("/warehouse/shelves");
}

export async function createWarehouseSector(input: {
  name: string;
  code?: string;
  notes?: string;
}): Promise<WarehouseSector> {
  const row = await apiClient.post<WarehouseSector>("/warehouse/sectors", input);
  emitWarehouseUpdated("storage");
  return row;
}

export async function updateWarehouseSector(
  id: string,
  input: Partial<{
    name: string;
    code: string;
    notes: string;
    isActive: boolean;
    sortOrder: number;
  }>,
): Promise<WarehouseSector> {
  const row = await apiClient.patch<WarehouseSector>(
    `/warehouse/sectors/${id}`,
    input,
  );
  emitWarehouseUpdated("storage");
  return row;
}

export async function deleteWarehouseSector(id: string): Promise<void> {
  await apiClient.delete(`/warehouse/sectors/${id}`);
  emitWarehouseUpdated("storage");
}

export async function createWarehouseLocation(input: {
  sectorId: string;
  name: string;
  code?: string;
  notes?: string;
}): Promise<WarehouseLocation> {
  const row = await apiClient.post<WarehouseLocation>(
    "/warehouse/locations",
    input,
  );
  emitWarehouseUpdated("storage");
  return row;
}

export async function updateWarehouseLocation(
  id: string,
  input: Partial<{
    sectorId: string;
    name: string;
    code: string;
    notes: string;
    isActive: boolean;
    sortOrder: number;
  }>,
): Promise<WarehouseLocation> {
  const row = await apiClient.patch<WarehouseLocation>(
    `/warehouse/locations/${id}`,
    input,
  );
  emitWarehouseUpdated("storage");
  return row;
}

export async function deleteWarehouseLocation(id: string): Promise<void> {
  await apiClient.delete(`/warehouse/locations/${id}`);
  emitWarehouseUpdated("storage");
}

export async function createWarehouseShelf(input: {
  locationId: string;
  name: string;
  code?: string;
  capacity?: number;
  notes?: string;
}): Promise<WarehouseShelf> {
  const row = await apiClient.post<WarehouseShelf>("/warehouse/shelves", input);
  emitWarehouseUpdated("storage");
  return row;
}

export async function updateWarehouseShelf(
  id: string,
  input: Partial<{
    locationId: string;
    name: string;
    code: string;
    capacity: number;
    notes: string;
    isActive: boolean;
    sortOrder: number;
  }>,
): Promise<WarehouseShelf> {
  const row = await apiClient.patch<WarehouseShelf>(
    `/warehouse/shelves/${id}`,
    input,
  );
  emitWarehouseUpdated("storage");
  return row;
}

export async function deleteWarehouseShelf(id: string): Promise<void> {
  await apiClient.delete(`/warehouse/shelves/${id}`);
  emitWarehouseUpdated("storage");
}

export type ShelfProductRow = {
  id: string;
  name: string;
  barcode?: string | null;
  stock: number;
  minStock: number;
  unit: string;
  salePrice: number;
  itemCode?: string | null;
  storagePath?: string;
};

export async function getShelfProducts(shelfId: string): Promise<{
  shelf: WarehouseShelf;
  pathCode: string;
  products: ShelfProductRow[];
}> {
  return apiClient.get(`/warehouse/shelves/${encodeURIComponent(shelfId)}/products`);
}

export async function getUnassignedProducts(
  take = 200,
): Promise<ShelfProductRow[]> {
  return apiClient.get(`/warehouse/unassigned-products?take=${take}`);
}

export async function assignProductsToShelf(
  shelfId: string,
  productIds: string[],
  regenerateCodes = false,
) {
  const row = await apiClient.post<{
    shelfId: string;
    pathCode: string;
    assignedCount: number;
    assigned: Array<{ id: string; name: string; barcode: string | null; itemCode: string }>;
  }>(`/warehouse/shelves/${encodeURIComponent(shelfId)}/assign`, {
    productIds,
    regenerateCodes,
  });
  emitWarehouseUpdated("storage");
  return row;
}

export async function unassignProductsFromShelf(
  shelfId: string,
  productIds: string[],
) {
  const row = await apiClient.post<{
    shelfId: string;
    unassignedCount: number;
  }>(`/warehouse/shelves/${encodeURIComponent(shelfId)}/unassign`, {
    productIds,
  });
  emitWarehouseUpdated("storage");
  return row;
}

export async function autoPlaceProducts(input?: {
  limit?: number;
  sectorId?: string;
}) {
  const row = await apiClient.post<{
    placed: number;
    assignments: Array<{
      productId: string;
      productName: string;
      shelfId: string;
      itemCode: string;
      pathCode: string;
    }>;
  }>("/warehouse/auto-place", input || {});
  emitWarehouseUpdated("storage");
  return row;
}

export async function ensureWarehouseCodes() {
  const row = await apiClient.post<{ ok: boolean; shelvesCreated?: number }>(
    "/warehouse/ensure-codes",
    {},
  );
  emitWarehouseUpdated("storage");
  return row;
}

export async function finalizeStockCountSession(input: {
  countId: string;
  actorName: string;
}): Promise<StockCount | null> {
  const list = getStockCounts();
  const idx = list.findIndex((c) => c.id === input.countId);
  if (idx < 0) return null;
  const session = list[idx];
  if (session.status === "COMPLETED") return session;

  for (const item of session.items) {
    if (item.variance === 0) continue;
    await apiClient.post("/warehouse/movements", {
      productId: item.productId,
      type: "ADJUST_COUNT",
      qtyDelta: item.variance,
      performedBy: input.actorName,
      location: item.storageLocation,
      notes: item.reason || `تسوية جرد (${session.countNumber})`,
      applyToStock: true,
    });
  }

  const completed: StockCount = {
    ...session,
    status: "COMPLETED",
    completedAt: new Date().toISOString(),
  };
  list[idx] = completed;
  writeSlice("stock_counts", list);
  emitWarehouseUpdated("stock_movements");
  return completed;
}
