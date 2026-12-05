import apiClient, { getTenantId } from "@/lib/api";
import { getSelectedBranchId, ALL_BRANCHES } from "@/lib/branch";
import type {
  Product,
  ProductExtendedMeta,
  PurchaseOrder,
  PurchaseOrderEvent,
  PurchaseOrderItem,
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
  window.dispatchEvent(new CustomEvent(WAREHOUSE_UPDATED_EVENT, { detail: { slice } }));
}

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// -----------------------------------------------------------------------------
// Extended Product Metadata (Brand, Origin, Category, Location, Alternatives)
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
// Suppliers
// -----------------------------------------------------------------------------

export function getSuppliers(): Supplier[] {
  return readSlice<Supplier[]>("suppliers", []);
}

export function saveSupplier(
  data: SupplierFormData,
  existingId?: string,
): Supplier {
  const list = getSuppliers();
  const now = new Date().toISOString();
  if (existingId) {
    const idx = list.findIndex((s) => s.id === existingId);
    if (idx >= 0) {
      const updated: Supplier = {
        ...list[idx],
        ...data,
        updatedAt: now,
      };
      list[idx] = updated;
      writeSlice("suppliers", list);
      return updated;
    }
  }
  const created: Supplier = {
    ...data,
    id: createId("sup"),
    createdAt: now,
    updatedAt: now,
  };
  writeSlice("suppliers", [created, ...list]);
  return created;
}

export function deleteSupplier(id: string): void {
  const list = getSuppliers().filter((s) => s.id !== id);
  writeSlice("suppliers", list);
}

// -----------------------------------------------------------------------------
// Supplier Price Quotes (Price Comparison Matrix)
// -----------------------------------------------------------------------------

export function getSupplierPrices(): SupplierProductPrice[] {
  return readSlice<SupplierProductPrice[]>("supplier_prices", []);
}

export function upsertSupplierPrice(input: {
  supplierId: string;
  productId: string;
  unitCost: number;
  minOrderQty: number;
  leadTimeDays: number;
  notes?: string;
}): SupplierProductPrice {
  const list = getSupplierPrices();
  const now = new Date().toISOString();
  const idx = list.findIndex(
    (p) => p.supplierId === input.supplierId && p.productId === input.productId,
  );
  if (idx >= 0) {
    const updated: SupplierProductPrice = {
      ...list[idx],
      ...input,
      updatedAt: now,
    };
    list[idx] = updated;
    writeSlice("supplier_prices", list);
    return updated;
  }
  const created: SupplierProductPrice = {
    id: createId("sp"),
    ...input,
    updatedAt: now,
  };
  writeSlice("supplier_prices", [created, ...list]);
  return created;
}

export function deleteSupplierPrice(id: string): void {
  writeSlice(
    "supplier_prices",
    getSupplierPrices().filter((p) => p.id !== id),
  );
}

// -----------------------------------------------------------------------------
// Stock Movements (Ledger)
// -----------------------------------------------------------------------------

export function getStockMovements(): StockMovement[] {
  return readSlice<StockMovement[]>("stock_movements", []);
}

export function appendStockMovement(
  movement: Omit<StockMovement, "id" | "createdAt">,
): StockMovement {
  const list = getStockMovements();
  const created: StockMovement = {
    ...movement,
    id: createId("mov"),
    createdAt: new Date().toISOString(),
  };
  writeSlice("stock_movements", [created, ...list].slice(0, 1000));
  return created;
}

export async function recordManualStockAdjustment(input: {
  product: Product;
  type: StockMovementType;
  qtyDelta: number;
  performedBy: string;
  location?: string;
  notes?: string;
}): Promise<Product> {
  const previousStock = Number(input.product.stock) || 0;
  const newStock = Math.max(0, previousStock + input.qtyDelta);
  const actualDelta = newStock - previousStock;

  const updated = await apiClient.patch<Product>(
    `/products/${encodeURIComponent(input.product.id)}`,
    { stock: newStock },
  );

  appendStockMovement({
    productId: input.product.id,
    productName: input.product.name,
    barcode: input.product.barcode,
    type: input.type,
    qtyDelta: actualDelta,
    previousStock,
    newStock,
    unitCost: Number(input.product.costPrice) || 0,
    referenceType: "MANUAL",
    referenceLabel: "تعديل مخزني",
    location: input.location,
    notes: input.notes,
    performedBy: input.performedBy,
  });

  return updated;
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
// Purchase Orders & Multi-Party Live Tracking
// -----------------------------------------------------------------------------

export function getPurchaseOrders(): PurchaseOrder[] {
  return readSlice<PurchaseOrder[]>("purchase_orders", []);
}

function nextPoNumber(existing: PurchaseOrder[]): string {
  const year = new Date().getFullYear();
  const seq = existing.length + 1;
  return `PO-${year}-${String(seq).padStart(4, "0")}`;
}

export function createPurchaseOrder(input: {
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
}): PurchaseOrder {
  const list = getPurchaseOrders();
  const now = new Date().toISOString();
  const stage: PurchaseOrderStage = input.stage ?? "REQUEST";
  const items: PurchaseOrderItem[] = input.items.map((it) => ({
    productId: it.productId,
    productName: it.productName,
    barcode: it.barcode,
    unit: it.unit,
    orderedQty: it.orderedQty,
    receivedQty: 0,
    unitCost: it.unitCost,
    totalCost: it.orderedQty * it.unitCost,
  }));
  const subtotal = items.reduce((s, it) => s + it.totalCost, 0);
  const discount = Math.max(0, input.discount ?? 0);
  const totalAmount = Math.max(0, subtotal - discount);

  const expectedDate =
    input.expectedDeliveryDate ||
    new Date(
      Date.now() + (input.supplier.leadTimeDays || 3) * 86_400_000,
    )
      .toISOString()
      .slice(0, 10);

  const initialEvent: PurchaseOrderEvent = {
    id: createId("poe"),
    stage,
    actorName: input.requestedBy,
    actorRole: input.actorRole ?? "WAREHOUSE",
    note:
      input.initialNote ||
      (stage === "SENT"
        ? "تم إنشاء وإرسال طلب الشراء مباشرة للمورد"
        : "تم إنشاء طلب الشراء"),
    createdAt: now,
  };

  const created: PurchaseOrder = {
    id: createId("po"),
    poNumber: nextPoNumber(list),
    stage,
    supplierId: input.supplier.id,
    supplierName: input.supplier.name,
    supplierPhone: input.supplier.whatsapp || input.supplier.phone,
    branchId: getSelectedBranchId(),
    requestedBy: input.requestedBy,
    approvedBy: stage !== "REQUEST" ? input.requestedBy : undefined,
    expectedDeliveryDate: expectedDate,
    sentVia: input.sentVia,
    items,
    subtotal,
    discount,
    totalAmount,
    paidAmount: 0,
    paymentStatus: "UNPAID",
    notes: input.notes,
    timeline: [initialEvent],
    createdAt: now,
    updatedAt: now,
  };

  writeSlice("purchase_orders", [created, ...list]);
  return created;
}

export function advancePurchaseOrderStage(input: {
  poId: string;
  nextStage: PurchaseOrderStage;
  actorName: string;
  actorRole: PurchaseOrderEvent["actorRole"];
  note: string;
  sentVia?: PurchaseOrder["sentVia"];
}): PurchaseOrder | null {
  const list = getPurchaseOrders();
  const idx = list.findIndex((p) => p.id === input.poId);
  if (idx < 0) return null;
  const current = list[idx];
  const now = new Date().toISOString();

  const event: PurchaseOrderEvent = {
    id: createId("poe"),
    stage: input.nextStage,
    actorName: input.actorName,
    actorRole: input.actorRole,
    note: input.note,
    createdAt: now,
  };

  const updated: PurchaseOrder = {
    ...current,
    stage: input.nextStage,
    approvedBy:
      input.nextStage === "APPROVED" ? input.actorName : current.approvedBy,
    sentVia: input.sentVia ?? current.sentVia,
    timeline: [event, ...current.timeline],
    updatedAt: now,
  };
  list[idx] = updated;
  writeSlice("purchase_orders", list);
  return updated;
}

export function addPurchaseOrderFollowUpNote(input: {
  poId: string;
  actorName: string;
  actorRole: PurchaseOrderEvent["actorRole"];
  note: string;
}): PurchaseOrder | null {
  const list = getPurchaseOrders();
  const idx = list.findIndex((p) => p.id === input.poId);
  if (idx < 0) return null;
  const current = list[idx];
  const now = new Date().toISOString();

  const event: PurchaseOrderEvent = {
    id: createId("poe"),
    stage: current.stage,
    actorName: input.actorName,
    actorRole: input.actorRole,
    note: input.note,
    createdAt: now,
  };

  const updated: PurchaseOrder = {
    ...current,
    timeline: [event, ...current.timeline],
    updatedAt: now,
  };
  list[idx] = updated;
  writeSlice("purchase_orders", list);
  return updated;
}

export async function receivePurchaseOrderGoods(input: {
  poId: string;
  receipts: Array<{ productId: string; receiveNowQty: number; unitCost?: number }>;
  products: Product[];
  actorName: string;
  updateCostPrice?: boolean;
  note?: string;
}): Promise<PurchaseOrder | null> {
  const list = getPurchaseOrders();
  const idx = list.findIndex((p) => p.id === input.poId);
  if (idx < 0) return null;
  const current = list[idx];
  const now = new Date().toISOString();

  const productMap = new Map(input.products.map((p) => [p.id, p]));
  const receiptMap = new Map(input.receipts.map((r) => [r.productId, r]));

  const updatedItems: PurchaseOrderItem[] = [];
  for (const item of current.items) {
    const rec = receiptMap.get(item.productId);
    const receiveNow = Math.max(0, rec?.receiveNowQty ?? 0);
    const newUnitCost = rec?.unitCost ?? item.unitCost;
    const newReceivedQty = Math.min(
      item.orderedQty,
      item.receivedQty + receiveNow,
    );
    const actualDelta = newReceivedQty - item.receivedQty;

    if (actualDelta > 0) {
      const prod = productMap.get(item.productId);
      if (prod) {
        const previousStock = Number(prod.stock) || 0;
        const newStock = previousStock + actualDelta;
        const patchBody: { stock: number; costPrice?: number } = {
          stock: newStock,
        };
        if (input.updateCostPrice && newUnitCost > 0) {
          patchBody.costPrice = newUnitCost;
        }
        await apiClient.patch(
          `/products/${encodeURIComponent(prod.id)}`,
          patchBody,
        );

        appendStockMovement({
          productId: prod.id,
          productName: prod.name,
          barcode: prod.barcode,
          type: "IN_PURCHASE",
          qtyDelta: actualDelta,
          previousStock,
          newStock,
          unitCost: newUnitCost,
          referenceType: "PO",
          referenceId: current.id,
          referenceLabel: current.poNumber,
          notes: `استلام بضاعة من المورد: ${current.supplierName}`,
          performedBy: input.actorName,
        });

        saveProductMeta(prod.id, { lastRestockedAt: now });
      }
    }

    updatedItems.push({
      ...item,
      receivedQty: newReceivedQty,
      unitCost: newUnitCost,
      totalCost: item.orderedQty * newUnitCost,
    });
  }

  const allReceived = updatedItems.every((i) => i.receivedQty >= i.orderedQty);
  const anyReceived = updatedItems.some((i) => i.receivedQty > 0);
  const nextStage: PurchaseOrderStage = allReceived
    ? "RECEIVED"
    : anyReceived
      ? "PARTIAL"
      : current.stage;

  const subtotal = updatedItems.reduce((s, i) => s + i.totalCost, 0);
  const totalAmount = Math.max(0, subtotal - current.discount);

  const event: PurchaseOrderEvent = {
    id: createId("poe"),
    stage: nextStage,
    actorName: input.actorName,
    actorRole: "WAREHOUSE",
    note:
      input.note ||
      (allReceived
        ? "تم استلام كامل الكميات وتحديث المخزون الفعلي"
        : "تم تسجيل استلام جزئي للبضاعة وتحديث المخزون"),
    createdAt: now,
  };

  const updated: PurchaseOrder = {
    ...current,
    stage: nextStage,
    items: updatedItems,
    subtotal,
    totalAmount,
    timeline: [event, ...current.timeline],
    updatedAt: now,
  };

  list[idx] = updated;
  writeSlice("purchase_orders", list);
  return updated;
}

// -----------------------------------------------------------------------------
// Supplier Payments (Payables)
// -----------------------------------------------------------------------------

export function getSupplierPayments(): SupplierPayment[] {
  return readSlice<SupplierPayment[]>("supplier_payments", []);
}

export function recordSupplierPayment(input: {
  supplierId: string;
  purchaseOrderId?: string;
  amount: number;
  method: SupplierPayment["method"];
  reference?: string;
  notes?: string;
  paidBy: string;
}): SupplierPayment {
  const payments = getSupplierPayments();
  const orders = getPurchaseOrders();
  let poNumber: string | undefined;

  if (input.purchaseOrderId) {
    const idx = orders.findIndex((o) => o.id === input.purchaseOrderId);
    if (idx >= 0) {
      const po = orders[idx];
      poNumber = po.poNumber;
      const newPaid = Math.min(po.totalAmount, po.paidAmount + input.amount);
      const paymentStatus =
        newPaid >= po.totalAmount
          ? "PAID"
          : newPaid > 0
            ? "PARTIAL"
            : "UNPAID";
      orders[idx] = {
        ...po,
        paidAmount: newPaid,
        paymentStatus,
        updatedAt: new Date().toISOString(),
      };
      writeSlice("purchase_orders", orders);
    }
  }

  const created: SupplierPayment = {
    id: createId("pay"),
    supplierId: input.supplierId,
    purchaseOrderId: input.purchaseOrderId,
    poNumber,
    amount: input.amount,
    method: input.method,
    reference: input.reference,
    notes: input.notes,
    paidBy: input.paidBy,
    paidAt: new Date().toISOString(),
  };

  writeSlice("supplier_payments", [created, ...payments]);
  return created;
}

// -----------------------------------------------------------------------------
// Stock Counts (Periodic & Surprise Inventory Audits)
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
    await apiClient.patch(`/products/${encodeURIComponent(item.productId)}`, {
      stock: Math.max(0, item.countedStock),
    });

    appendStockMovement({
      productId: item.productId,
      productName: item.productName,
      barcode: item.barcode,
      type: "ADJUST_COUNT",
      qtyDelta: item.variance,
      previousStock: item.systemStock,
      newStock: Math.max(0, item.countedStock),
      unitCost: item.unitCost,
      referenceType: "COUNT",
      referenceId: session.id,
      referenceLabel: session.countNumber,
      location: item.storageLocation,
      notes: item.reason || `تسوية جرد (${session.countNumber})`,
      performedBy: input.actorName,
    });
  }

  const completed: StockCount = {
    ...session,
    status: "COMPLETED",
    completedAt: new Date().toISOString(),
  };
  list[idx] = completed;
  writeSlice("stock_counts", list);
  return completed;
}
