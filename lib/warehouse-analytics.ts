import type {
  Invoice,
  Product,
  ProductExtendedMeta,
  PurchaseOrder,
  Supplier,
  SupplierPayment,
  SupplierProductPrice,
} from "@/types";

export type VelocityClass = "FAST" | "NORMAL" | "SLOW" | "DEAD";
export type AbcClass = "A" | "B" | "C";
export type ReorderUrgency =
  | "OUT_OF_STOCK"
  | "CRITICAL"
  | "HIGH_DEMAND"
  | "LOW_STOCK";

export interface SupplierOptionQuote {
  supplier: Supplier;
  unitCost: number;
  minOrderQty: number;
  leadTimeDays: number;
  isPreferred: boolean;
  isCheapest: boolean;
  compositeScore: number;
}

export interface ProductIntelligence {
  product: Product;
  meta?: ProductExtendedMeta;
  soldQty30d: number;
  soldQty90d: number;
  revenue30d: number;
  revenue90d: number;
  dailyVelocity: number;
  daysOfStockRemaining: number | null;
  lastSoldAt: string | null;
  daysSinceLastSale: number | null;
  velocityClass: VelocityClass;
  abcClass: AbcClass;
  turnoverRate30d: number;
  costValue: number;
  saleValue: number;
  potentialProfit: number;
  profitMarginPercent: number;
  // Reorder Intelligence
  needsReorder: boolean;
  reorderUrgency: ReorderUrgency | null;
  suggestedOrderQty: number;
  bestSupplier: SupplierOptionQuote | null;
  estimatedOrderCost: number;
  // Dead-Stock Clearance Intelligence
  isStagnant: boolean;
  deadStockCapital: number;
  suggestedDiscountPercent: number;
  suggestedClearancePrice: number;
}

export interface WarehouseSummaryKPIs {
  totalProducts: number;
  totalUnits: number;
  totalCostValue: number;
  totalSaleValue: number;
  totalPotentialProfit: number;
  urgentReorderCount: number;
  outOfStockCount: number;
  highDemandAlertCount: number;
  deadStockCount: number;
  slowStockCount: number;
  deadStockCapital: number;
  averageTurnover30d: number;
}

export interface SupplierAnalytics {
  supplier: Supplier;
  totalOrders: number;
  openOrders: number;
  receivedOrders: number;
  totalSpend: number;
  totalPaid: number;
  balanceDue: number;
  quotedProductsCount: number;
  compositeScore: number;
}

const MS_PER_DAY = 86_400_000;

function daysBetween(fromIso: string | Date, to: Date): number {
  const from = new Date(fromIso).getTime();
  if (Number.isNaN(from)) return 0;
  return Math.max(0, Math.floor((to.getTime() - from) / MS_PER_DAY));
}

export function analyzeInventoryIntelligence(input: {
  products: Product[];
  invoices: Invoice[];
  metaMap: Record<string, ProductExtendedMeta>;
  suppliers: Supplier[];
  supplierPrices: SupplierProductPrice[];
  now?: Date;
}): {
  items: ProductIntelligence[];
  reorderAlerts: ProductIntelligence[];
  deadStockItems: ProductIntelligence[];
  kpis: WarehouseSummaryKPIs;
} {
  const now = input.now ?? new Date();
  const cutoff30d = now.getTime() - 30 * MS_PER_DAY;
  const cutoff90d = now.getTime() - 90 * MS_PER_DAY;

  const salesAgg = new Map<
    string,
    {
      qty30d: number;
      qty90d: number;
      rev30d: number;
      rev90d: number;
      lastSoldMs: number | null;
    }
  >();

  for (const inv of input.invoices) {
    if (inv.status === "CANCELLED") continue;
    const invMs = new Date(inv.createdAt).getTime();
    if (Number.isNaN(invMs)) continue;

    for (const line of inv.products ?? []) {
      const pid = line.productId;
      const qty = Number(line.quantity) || 0;
      const lineRev =
        Number(line.total) || qty * (Number(line.unitPrice) || 0);
      const cur = salesAgg.get(pid) ?? {
        qty30d: 0,
        qty90d: 0,
        rev30d: 0,
        rev90d: 0,
        lastSoldMs: null,
      };
      if (cur.lastSoldMs === null || invMs > cur.lastSoldMs) {
        cur.lastSoldMs = invMs;
      }
      if (invMs >= cutoff90d) {
        cur.qty90d += qty;
        cur.rev90d += lineRev;
      }
      if (invMs >= cutoff30d) {
        cur.qty30d += qty;
        cur.rev30d += lineRev;
      }
      salesAgg.set(pid, cur);
    }
  }

  const activeSuppliers = input.suppliers.filter((s) => s.isActive);
  const supplierById = new Map(activeSuppliers.map((s) => [s.id, s]));

  // Pre-group supplier quotes by productId
  const quotesByProduct = new Map<string, SupplierProductPrice[]>();
  for (const sp of input.supplierPrices) {
    if (!supplierById.has(sp.supplierId)) continue;
    const list = quotesByProduct.get(sp.productId) ?? [];
    list.push(sp);
    quotesByProduct.set(sp.productId, list);
  }

  // Build base records
  const rawItems = input.products.map((product) => {
    const meta = input.metaMap[product.id];
    const agg = salesAgg.get(product.id);
    const soldQty30d = agg?.qty30d ?? 0;
    const soldQty90d = agg?.qty90d ?? 0;
    const revenue30d = agg?.rev30d ?? 0;
    const revenue90d = agg?.rev90d ?? 0;

    const dailyVelocity =
      soldQty30d > 0
        ? soldQty30d / 30
        : soldQty90d > 0
          ? soldQty90d / 90
          : 0;

    const stock = Math.max(0, Number(product.stock) || 0);
    const minStock = Math.max(0, Number(product.minStock) || 0);
    const costPrice = Math.max(0, Number(product.costPrice) || 0);
    const salePrice = Math.max(0, Number(product.salePrice) || 0);

    const daysOfStockRemaining =
      dailyVelocity > 0 ? Math.round((stock / dailyVelocity) * 10) / 10 : null;

    const lastSoldAt =
      agg?.lastSoldMs !== null && agg?.lastSoldMs !== undefined
        ? new Date(agg.lastSoldMs).toISOString()
        : null;
    const daysSinceLastSale = lastSoldAt ? daysBetween(lastSoldAt, now) : null;
    const ageDays = daysBetween(product.createdAt, now);

    // Velocity classification
    let velocityClass: VelocityClass = "NORMAL";
    if (dailyVelocity >= 0.35 || soldQty30d >= 10) {
      velocityClass = "FAST";
    } else if (
      stock > 0 &&
      ((daysSinceLastSale !== null && daysSinceLastSale >= 60) ||
        (daysSinceLastSale === null && ageDays >= 45 && soldQty90d === 0))
    ) {
      velocityClass = "DEAD";
    } else if (
      stock > 0 &&
      ((daysSinceLastSale !== null && daysSinceLastSale >= 30) ||
        (soldQty30d === 0 && soldQty90d > 0) ||
        (daysSinceLastSale === null && ageDays >= 21 && soldQty90d === 0))
    ) {
      velocityClass = "SLOW";
    }

    const turnoverRate30d =
      stock > 0
        ? Math.round((soldQty30d / stock) * 100) / 100
        : soldQty30d > 0
          ? soldQty30d
          : 0;

    const costValue = stock * costPrice;
    const saleValue = stock * salePrice;
    const potentialProfit = Math.max(0, saleValue - costValue);
    const profitMarginPercent =
      costPrice > 0
        ? Math.round(((salePrice - costPrice) / costPrice) * 100 * 10) / 10
        : 0;

    // Supplier matching
    const productQuotes = quotesByProduct.get(product.id) ?? [];
    const minQuotedCost =
      productQuotes.length > 0
        ? Math.min(...productQuotes.map((q) => q.unitCost))
        : costPrice;

    const quoteOptions: SupplierOptionQuote[] = productQuotes
      .map((q) => {
        const sup = supplierById.get(q.supplierId)!;
        const compositeScore = Math.round(
          sup.rating * 12 + sup.onTimeRate * 0.25 + sup.qualityScore * 0.15,
        );
        return {
          supplier: sup,
          unitCost: q.unitCost,
          minOrderQty: q.minOrderQty,
          leadTimeDays: q.leadTimeDays || sup.leadTimeDays,
          isPreferred: meta?.preferredSupplierId === sup.id,
          isCheapest: q.unitCost <= minQuotedCost,
          compositeScore,
        };
      })
      .sort((a, b) => {
        if (a.isPreferred !== b.isPreferred) return a.isPreferred ? -1 : 1;
        if (a.unitCost !== b.unitCost) return a.unitCost - b.unitCost;
        return b.compositeScore - a.compositeScore;
      });

    let bestSupplier: SupplierOptionQuote | null = quoteOptions[0] ?? null;
    if (!bestSupplier && meta?.preferredSupplierId) {
      const pref = supplierById.get(meta.preferredSupplierId);
      if (pref) {
        bestSupplier = {
          supplier: pref,
          unitCost: costPrice,
          minOrderQty: 1,
          leadTimeDays: meta.leadTimeDays || pref.leadTimeDays,
          isPreferred: true,
          isCheapest: true,
          compositeScore: Math.round(
            pref.rating * 12 + pref.onTimeRate * 0.25 + pref.qualityScore * 0.15,
          ),
        };
      }
    } else if (!bestSupplier && activeSuppliers.length > 0) {
      const topSup = [...activeSuppliers].sort(
        (a, b) =>
          b.rating * 12 +
          b.onTimeRate * 0.25 -
          (a.rating * 12 + a.onTimeRate * 0.25),
      )[0];
      if (topSup) {
        bestSupplier = {
          supplier: topSup,
          unitCost: costPrice,
          minOrderQty: 1,
          leadTimeDays: topSup.leadTimeDays,
          isPreferred: false,
          isCheapest: true,
          compositeScore: Math.round(
            topSup.rating * 12 +
              topSup.onTimeRate * 0.25 +
              topSup.qualityScore * 0.15,
          ),
        };
      }
    }

    const leadTimeDays =
      meta?.leadTimeDays ?? bestSupplier?.leadTimeDays ?? 3;

    // Reorder Urgency & Smart Qty
    let reorderUrgency: ReorderUrgency | null = null;
    if (stock <= 0) {
      reorderUrgency = "OUT_OF_STOCK";
    } else if (
      stock <= minStock &&
      daysOfStockRemaining !== null &&
      daysOfStockRemaining <= leadTimeDays + 2
    ) {
      reorderUrgency = "CRITICAL";
    } else if (
      velocityClass === "FAST" &&
      daysOfStockRemaining !== null &&
      daysOfStockRemaining <= leadTimeDays + 7
    ) {
      reorderUrgency = "HIGH_DEMAND";
    } else if (stock <= minStock) {
      reorderUrgency = "LOW_STOCK";
    }

    const needsReorder = reorderUrgency !== null;
    const velocityTarget =
      dailyVelocity > 0 ? Math.ceil(dailyVelocity * (leadTimeDays + 14)) : 0;
    const minTarget = minStock > 0 ? minStock * 2 : 5;
    const desiredStock = Math.max(velocityTarget, minTarget, meta?.reorderQty ?? 0);
    const rawOrderQty = Math.max(1, desiredStock - stock);
    const suggestedOrderQty = bestSupplier
      ? Math.max(rawOrderQty, bestSupplier.minOrderQty)
      : rawOrderQty;
    const estimatedOrderCost =
      suggestedOrderQty * (bestSupplier?.unitCost ?? costPrice);

    // Dead-Stock Clearance
    const isStagnant =
      stock > 0 && (velocityClass === "DEAD" || velocityClass === "SLOW");
    const deadStockCapital = velocityClass === "DEAD" ? costValue : 0;

    let suggestedDiscountPercent = 0;
    if (velocityClass === "DEAD") {
      suggestedDiscountPercent =
        daysSinceLastSale !== null && daysSinceLastSale >= 90 ? 25 : 20;
    } else if (velocityClass === "SLOW") {
      suggestedDiscountPercent = 10;
    }

    const rawDiscountedPrice =
      salePrice > 0
        ? Math.round(salePrice * (1 - suggestedDiscountPercent / 100))
        : 0;
    // Preserve at least costPrice for SLOW items; allow clearing near cost for severe DEAD stock
    const floorPrice =
      velocityClass === "DEAD"
        ? Math.round(costPrice * 0.95)
        : Math.round(costPrice * 1.02);
    const suggestedClearancePrice =
      salePrice > 0
        ? Math.max(floorPrice, Math.min(salePrice, rawDiscountedPrice))
        : 0;

    return {
      product,
      meta,
      soldQty30d,
      soldQty90d,
      revenue30d,
      revenue90d,
      dailyVelocity: Math.round(dailyVelocity * 100) / 100,
      daysOfStockRemaining,
      lastSoldAt,
      daysSinceLastSale,
      velocityClass,
      abcClass: "C" as AbcClass,
      turnoverRate30d,
      costValue,
      saleValue,
      potentialProfit,
      profitMarginPercent,
      needsReorder,
      reorderUrgency,
      suggestedOrderQty,
      bestSupplier,
      estimatedOrderCost,
      isStagnant,
      deadStockCapital,
      suggestedDiscountPercent,
      suggestedClearancePrice,
    };
  });

  // ABC Classification based on 90d revenue
  const totalRev90d = rawItems.reduce((sum, it) => sum + it.revenue90d, 0);
  if (totalRev90d > 0) {
    const sortedByRev = [...rawItems].sort((a, b) => b.revenue90d - a.revenue90d);
    let cumulative = 0;
    for (const item of sortedByRev) {
      if (item.revenue90d <= 0) {
        item.abcClass = "C";
        continue;
      }
      cumulative += item.revenue90d;
      const share = cumulative / totalRev90d;
      if (share <= 0.8) item.abcClass = "A";
      else if (share <= 0.95) item.abcClass = "B";
      else item.abcClass = "C";
    }
  }

  const urgencyRank: Record<ReorderUrgency, number> = {
    OUT_OF_STOCK: 0,
    CRITICAL: 1,
    HIGH_DEMAND: 2,
    LOW_STOCK: 3,
  };

  const reorderAlerts = rawItems
    .filter((i) => i.needsReorder)
    .sort((a, b) => {
      const rankDiff =
        urgencyRank[a.reorderUrgency!] - urgencyRank[b.reorderUrgency!];
      if (rankDiff !== 0) return rankDiff;
      return b.dailyVelocity - a.dailyVelocity;
    });

  const deadStockItems = rawItems
    .filter((i) => i.isStagnant)
    .sort((a, b) => {
      if (a.velocityClass !== b.velocityClass) {
        return a.velocityClass === "DEAD" ? -1 : 1;
      }
      return b.costValue - a.costValue;
    });

  const turnoverItems = rawItems.filter((i) => i.product.stock > 0 || i.soldQty30d > 0);
  const averageTurnover30d =
    turnoverItems.length > 0
      ? Math.round(
          (turnoverItems.reduce((s, i) => s + i.turnoverRate30d, 0) /
            turnoverItems.length) *
            100,
        ) / 100
      : 0;

  const kpis: WarehouseSummaryKPIs = {
    totalProducts: rawItems.length,
    totalUnits: rawItems.reduce((s, i) => s + (Number(i.product.stock) || 0), 0),
    totalCostValue: rawItems.reduce((s, i) => s + i.costValue, 0),
    totalSaleValue: rawItems.reduce((s, i) => s + i.saleValue, 0),
    totalPotentialProfit: rawItems.reduce((s, i) => s + i.potentialProfit, 0),
    urgentReorderCount: reorderAlerts.length,
    outOfStockCount: reorderAlerts.filter(
      (i) => i.reorderUrgency === "OUT_OF_STOCK",
    ).length,
    highDemandAlertCount: reorderAlerts.filter(
      (i) => i.reorderUrgency === "HIGH_DEMAND",
    ).length,
    deadStockCount: rawItems.filter((i) => i.velocityClass === "DEAD").length,
    slowStockCount: rawItems.filter((i) => i.velocityClass === "SLOW").length,
    deadStockCapital: rawItems.reduce((s, i) => s + i.deadStockCapital, 0),
    averageTurnover30d,
  };

  return { items: rawItems, reorderAlerts, deadStockItems, kpis };
}

export function analyzeSuppliers(input: {
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  payments: SupplierPayment[];
  supplierPrices: SupplierProductPrice[];
}): SupplierAnalytics[] {
  return input.suppliers
    .map((supplier) => {
      const pos = input.purchaseOrders.filter(
        (po) => po.supplierId === supplier.id && po.stage !== "CANCELLED",
      );
      const openOrders = pos.filter((po) => po.stage !== "RECEIVED").length;
      const receivedOrders = pos.filter((po) => po.stage === "RECEIVED").length;
      const totalSpend = pos.reduce((s, po) => s + po.totalAmount, 0);
      const poPaid = pos.reduce((s, po) => s + po.paidAmount, 0);
      const directPayments = input.payments
        .filter((p) => p.supplierId === supplier.id && !p.purchaseOrderId)
        .reduce((s, p) => s + p.amount, 0);
      const totalPaid = poPaid + directPayments;
      const balanceDue = Math.max(0, totalSpend - totalPaid);
      const quotedProductsCount = input.supplierPrices.filter(
        (sp) => sp.supplierId === supplier.id,
      ).length;
      const compositeScore = Math.min(
        100,
        Math.round(
          supplier.rating * 10 +
            supplier.onTimeRate * 0.3 +
            supplier.qualityScore * 0.2,
        ),
      );

      return {
        supplier,
        totalOrders: pos.length,
        openOrders,
        receivedOrders,
        totalSpend,
        totalPaid,
        balanceDue,
        quotedProductsCount,
        compositeScore,
      };
    })
    .sort((a, b) => b.compositeScore - a.compositeScore);
}
