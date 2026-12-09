"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownUp,
  Barcode,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Flame,
  Loader2,
  MessageCircle,
  Package,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Tag,
  TrendingDown,
  TrendingUp,
  Truck,
  Warehouse,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import apiClient from "@/lib/api";
import { extractListData } from "@/lib/list-response";
import {
  analyzeInventoryIntelligence,
  type ProductIntelligence,
  type ReorderUrgency,
} from "@/lib/warehouse-analytics";
import {
  applyDeadStockClearancePrice,
  createPurchaseOrder,
  createStockCountSession,
  finalizeStockCountSession,
  getProductMetaMap,
  getStockCounts,
  getStockMovements,
  getSupplierPrices,
  getSuppliers,
  recordManualStockAdjustment,
  saveSupplier,
  updateStockCountSessionItems,
  WAREHOUSE_UPDATED_EVENT,
} from "@/lib/warehouse-api";
import { purchaseOrderWhatsappMessage, whatsappHref } from "@/lib/whatsapp";
import type {
  Invoice,
  Product,
  ProductExtendedMeta,
  StockCount,
  StockCountType,
  StockMovement,
  StockMovementType,
  Supplier,
  SupplierFormData,
  SupplierProductPrice,
} from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveModal } from "@/components/responsive-modal";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

const URGENCY_STYLES: Record<
  ReorderUrgency,
  { badge: string; icon: React.ElementType }
> = {
  OUT_OF_STOCK: {
    badge: "bg-destructive/15 text-destructive border-destructive/30",
    icon: AlertTriangle,
  },
  CRITICAL: {
    badge: "bg-red-500/15 text-red-600 border-red-500/30",
    icon: Flame,
  },
  HIGH_DEMAND: {
    badge: "bg-amber-500/15 text-amber-700 border-amber-500/30",
    icon: TrendingUp,
  },
  LOW_STOCK: {
    badge: "bg-orange-500/15 text-orange-700 border-orange-500/30",
    icon: AlertTriangle,
  },
};

const MOVEMENT_LABELS: Record<StockMovementType, string> = {
  IN_PURCHASE: "وارد مشتريات",
  OUT_SALE: "منصرف مبيعات",
  ADJUST_COUNT: "تسوية جرد",
  ADJUST_MANUAL: "تعديل يدوي",
  DAMAGE: "تالف / هالك",
  RETURN_IN: "مرتجع للمخزن",
  TRANSFER: "تحويل مخزني",
};

export function WarehousePage() {
  const { t, locale } = useTranslation();
  const { user, tenant, hasPermission } = useAuth();
  const canWrite = hasPermission("products", "write");

  const [products, setProducts] = React.useState<Product[]>([]);
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [metaMap, setMetaMap] = React.useState<Record<string, ProductExtendedMeta>>({});
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [supplierPrices, setSupplierPrices] = React.useState<SupplierProductPrice[]>([]);
  const [movements, setMovements] = React.useState<StockMovement[]>([]);
  const [stockCounts, setStockCounts] = React.useState<StockCount[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  const [activeTab, setActiveTab] = React.useState("reorder");
  const [urgencyFilter, setUrgencyFilter] = React.useState<"ALL" | ReorderUrgency>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");

  // Custom order qty per product in Reorder tab
  const [customOrderQtys, setCustomOrderQtys] = React.useState<Record<string, number>>({});
  const [customOrderSuppliers, setCustomOrderSuppliers] = React.useState<Record<string, string>>({});

  // Quick Supplier creation modal when ordering without any suppliers
  const [quickSupplierOpen, setQuickSupplierOpen] = React.useState(false);
  const [pendingOrderItem, setPendingOrderItem] = React.useState<ProductIntelligence | null>(null);
  const [quickSupForm, setQuickSupForm] = React.useState<SupplierFormData>({
    name: "",
    contactName: "",
    phone: "",
    whatsapp: "",
    category: "oils",
    paymentTerms: "CASH",
    leadTimeDays: 2,
    rating: 5,
    onTimeRate: 95,
    qualityScore: 95,
    isActive: true,
  });

  // Manual Stock Movement modal
  const [movementModalOpen, setMovementModalOpen] = React.useState(false);
  const [movProductId, setMovProductId] = React.useState("");
  const [movType, setMovType] = React.useState<StockMovementType>("ADJUST_MANUAL");
  const [movDirection, setMovDirection] = React.useState<"add" | "sub">("add");
  const [movQty, setMovQty] = React.useState(1);
  const [movNotes, setMovNotes] = React.useState("");
  const [isSavingMovement, setIsSavingMovement] = React.useState(false);

  // Dead stock custom clearance prices
  const [clearancePrices, setClearancePrices] = React.useState<Record<string, number>>({});
  const [applyingDiscountId, setApplyingDiscountId] = React.useState<string | null>(null);

  // Stock Count state
  const [newCountModalOpen, setNewCountModalOpen] = React.useState(false);
  const [newCountType, setNewCountType] = React.useState<StockCountType>("PERIODIC");
  const [newCountNotes, setNewCountNotes] = React.useState("");
  const [activeCountId, setActiveCountId] = React.useState<string | null>(null);
  const [barcodeScanInput, setBarcodeScanInput] = React.useState("");
  const [isFinalizingCount, setIsFinalizingCount] = React.useState(false);

  const loadLocalSlices = React.useCallback(async () => {
    setMetaMap(getProductMetaMap());
    const counts = getStockCounts();
    setStockCounts(counts);
    if (!activeCountId && counts.length > 0) {
      const draft = counts.find((c) => c.status === "DRAFT");
      if (draft) setActiveCountId(draft.id);
    }
    try {
      const [sups, prices, movs] = await Promise.all([
        getSuppliers(),
        getSupplierPrices(),
        getStockMovements(),
      ]);
      setSuppliers(sups);
      setSupplierPrices(prices);
      setMovements(movs);
    } catch (error) {
      console.error(error);
    }
  }, [activeCountId]);

  const loadAll = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [prodRes, invRes] = await Promise.all([
        apiClient.get<{ data: Product[] }>("/products?take=500"),
        hasPermission("invoices", "read")
          ? apiClient
              .get<{ data: Invoice[] }>("/invoices?take=2000")
              .catch(() => ({ data: [] as Invoice[] }))
          : Promise.resolve({ data: [] as Invoice[] }),
      ]);
      setProducts(extractListData(prodRes));
      setInvoices(extractListData(invRes));
      await loadLocalSlices();
    } catch (error) {
      console.error(error);
      toast.error(t.messages.error.fetchFailed);
    } finally {
      setIsLoading(false);
    }
  }, [hasPermission, loadLocalSlices, t.messages.error.fetchFailed]);

  React.useEffect(() => {
    void loadAll();
    const onWh = () => {
      void loadLocalSlices();
    };
    window.addEventListener(WAREHOUSE_UPDATED_EVENT, onWh);
    return () => {
      window.removeEventListener(WAREHOUSE_UPDATED_EVENT, onWh);
    };
  }, [loadAll, loadLocalSlices]);

  const intelligence = React.useMemo(
    () =>
      analyzeInventoryIntelligence({
        products,
        invoices,
        metaMap,
        suppliers,
        supplierPrices,
      }),
    [products, invoices, metaMap, suppliers, supplierPrices],
  );

  const productById = React.useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const filteredAlerts = React.useMemo(() => {
    return intelligence.reorderAlerts.filter((item) => {
      if (urgencyFilter !== "ALL" && item.reorderUrgency !== urgencyFilter) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.product.name.toLowerCase().includes(q) ||
        item.product.barcode?.toLowerCase().includes(q) ||
        item.meta?.brand?.toLowerCase().includes(q)
      );
    });
  }, [intelligence.reorderAlerts, urgencyFilter, searchQuery]);

  const filteredDeadStock = React.useMemo(() => {
    if (!searchQuery.trim()) return intelligence.deadStockItems;
    const q = searchQuery.toLowerCase();
    return intelligence.deadStockItems.filter(
      (i) =>
        i.product.name.toLowerCase().includes(q) ||
        i.meta?.brand?.toLowerCase().includes(q),
    );
  }, [intelligence.deadStockItems, searchQuery]);

  const filteredMovements = React.useMemo(() => {
    if (!searchQuery.trim()) return movements;
    const q = searchQuery.toLowerCase();
    return movements.filter(
      (m) =>
        m.productName.toLowerCase().includes(q) ||
        m.referenceLabel?.toLowerCase().includes(q) ||
        m.notes?.toLowerCase().includes(q),
    );
  }, [movements, searchQuery]);

  const activeCount = React.useMemo(
    () => stockCounts.find((c) => c.id === activeCountId) ?? stockCounts[0] ?? null,
    [stockCounts, activeCountId],
  );

  const sym = t.currency.symbol;

  const dispatchInstantSupplierOrder = async (
    item: ProductIntelligence,
    supplierOverride?: Supplier,
    openWhatsapp = true,
  ) => {
    const selectedSupId = customOrderSuppliers[item.product.id];
    const supplier =
      supplierOverride ||
      suppliers.find((s) => s.id === selectedSupId) ||
      item.bestSupplier?.supplier ||
      suppliers.find((s) => s.isActive);

    if (!supplier) {
      setPendingOrderItem(item);
      setQuickSupplierOpen(true);
      return;
    }

    const qty = customOrderQtys[item.product.id] ?? item.suggestedOrderQty;
    const quote = supplierPrices.find(
      (sp) => sp.supplierId === supplier.id && sp.productId === item.product.id,
    );
    const unitCost = quote?.unitCost ?? Number(item.product.costPrice) ?? 0;

    try {
      const po = await createPurchaseOrder({
        supplier,
        items: [
          {
            productId: item.product.id,
            productName: item.product.name,
            barcode: item.product.barcode,
            unit: item.product.unit,
            orderedQty: qty,
            unitCost,
          },
        ],
        stage: openWhatsapp ? "SENT" : "REQUEST",
        requestedBy: user?.name || "مسؤول المخزن",
        actorRole: "WAREHOUSE",
        sentVia: openWhatsapp ? "WHATSAPP" : "MANUAL",
        initialNote: openWhatsapp
          ? `تم إنشاء وإرسال طلب توريد فوري بضغطة زر (${item.reorderUrgency})`
          : "تم رفع طلب شراء تلقائي من مركز تنبيهات المخزون",
      });

      toast.success(
        `تم إنشاء أمر الشراء ${po.poNumber} للمورد ${supplier.name}`,
      );

      if (openWhatsapp) {
        const msg = purchaseOrderWhatsappMessage({
          workshopName: tenant?.name,
          poNumber: po.poNumber,
          supplierName: supplier.name,
          items: [
            {
              name: item.product.name,
              qty,
              unit: t.products.units[item.product.unit],
              unitCost,
            },
          ],
          totalAmount: po.totalAmount,
          currency: sym,
          expectedDate: po.expectedDeliveryDate,
        });
        const href = whatsappHref(supplier.whatsapp || supplier.phone, msg);
        if (href) {
          window.open(href, "_blank", "noopener,noreferrer");
        } else {
          toast.info("تم حفظ أمر الشراء، لكن رقم واتساب المورد غير مكتمل.");
        }
      }
      await loadLocalSlices();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    }
  };

  const handleQuickSupplierSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSupForm.name.trim() || !quickSupForm.phone.trim()) {
      toast.error(t.validation.required);
      return;
    }
    try {
      const created = await saveSupplier(quickSupForm);
      setQuickSupplierOpen(false);
      setQuickSupForm((prev) => ({ ...prev, name: "", phone: "", whatsapp: "" }));
      await loadLocalSlices();
      if (pendingOrderItem) {
        const target = pendingOrderItem;
        setPendingOrderItem(null);
        await dispatchInstantSupplierOrder(target, created, true);
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    }
  };

  const handleApplyClearanceDiscount = async (item: ProductIntelligence) => {
    if (!canWrite) return;
    const newPrice =
      clearancePrices[item.product.id] ?? item.suggestedClearancePrice;
    if (newPrice <= 0 || newPrice >= Number(item.product.salePrice)) {
      toast.error("سعر التخفيض يجب أن يكون أقل من سعر البيع الحالي");
      return;
    }
    setApplyingDiscountId(item.product.id);
    try {
      await applyDeadStockClearancePrice({
        product: item.product,
        newSalePrice: newPrice,
        newMinPrice: Math.min(newPrice, Number(item.product.minPrice) || newPrice),
      });
      toast.success(`تم تطبيق سعر التخفيض على ${item.product.name}`);
      await loadAll();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.saveFailed,
      );
    } finally {
      setApplyingDiscountId(null);
    }
  };

  const handleSaveManualMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = productById.get(movProductId);
    if (!prod || movQty <= 0) {
      toast.error(t.validation.required);
      return;
    }
    const signedDelta =
      movType === "DAMAGE" || (movType === "ADJUST_MANUAL" && movDirection === "sub")
        ? -Math.abs(movQty)
        : Math.abs(movQty);

    setIsSavingMovement(true);
    try {
      await recordManualStockAdjustment({
        product: prod,
        type: movType,
        qtyDelta: signedDelta,
        performedBy: user?.name || "مسؤول المخزن",
        location: metaMap[prod.id]?.storageLocation,
        notes: movNotes.trim() || undefined,
      });
      toast.success("تم تسجيل حركة المخزون وتحديث الرصيد الفعلي");
      setMovementModalOpen(false);
      setMovNotes("");
      setMovQty(1);
      await loadAll();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.saveFailed,
      );
    } finally {
      setIsSavingMovement(false);
    }
  };

  const handleStartStockCount = (e: React.FormEvent) => {
    e.preventDefault();
    if (products.length === 0) {
      toast.error("لا توجد منتجات للجرد");
      return;
    }
    const session = createStockCountSession({
      type: newCountType,
      products,
      metaMap,
      performedBy: user?.name || "مسؤول المخزن",
      notes: newCountNotes.trim() || undefined,
    });
    setActiveCountId(session.id);
    setNewCountModalOpen(false);
    setNewCountNotes("");
    toast.success(`تم فتح جلسة الجرد ${session.countNumber}`);
  };

  const handleCountBarcodeScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCount || activeCount.status !== "DRAFT") return;
    const code = barcodeScanInput.trim().toLowerCase();
    if (!code) return;
    const idx = activeCount.items.findIndex(
      (it) =>
        it.barcode?.toLowerCase() === code ||
        it.productName.toLowerCase().includes(code),
    );
    if (idx < 0) {
      toast.error(`لم يتم العثور على صنف مطابق لـ "${barcodeScanInput}"`);
      return;
    }
    const nextItems = activeCount.items.map((it, i) =>
      i === idx ? { ...it, countedStock: it.countedStock + 1 } : it,
    );
    updateStockCountSessionItems(activeCount.id, nextItems);
    toast.success(`+1 ${activeCount.items[idx].productName}`);
    setBarcodeScanInput("");
  };

  const handleCountQtyChange = (productId: string, countedStock: number) => {
    if (!activeCount || activeCount.status !== "DRAFT") return;
    const nextItems = activeCount.items.map((it) =>
      it.productId === productId
        ? { ...it, countedStock: Math.max(0, countedStock) }
        : it,
    );
    updateStockCountSessionItems(activeCount.id, nextItems);
  };

  const handleFinalizeCount = async () => {
    if (!activeCount || activeCount.status !== "DRAFT") return;
    setIsFinalizingCount(true);
    try {
      await finalizeStockCountSession({
        countId: activeCount.id,
        actorName: user?.name || "مسؤول المخزن",
      });
      toast.success("تم اعتماد الجرد وتسوية فروقات المخزون في النظام");
      await loadAll();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.saveFailed,
      );
    } finally {
      setIsFinalizingCount(false);
    }
  };

  const topTurnoverChartData = React.useMemo(
    () =>
      [...intelligence.items]
        .sort((a, b) => b.soldQty30d - a.soldQty30d)
        .slice(0, 8)
        .map((it) => ({
          name:
            it.product.name.length > 14
              ? `${it.product.name.slice(0, 14)}…`
              : it.product.name,
          sold: it.soldQty30d,
          stock: it.product.stock,
        })),
    [intelligence.items],
  );

  const abcDistribution = React.useMemo(() => {
    const counts = { A: 0, B: 0, C: 0 };
    for (const it of intelligence.items) counts[it.abcClass] += 1;
    return [
      { name: "فئة A (أعلى 80% إيراد)", value: counts.A, fill: "var(--chart-1)" },
      { name: "فئة B (15% إيراد)", value: counts.B, fill: "var(--chart-2)" },
      { name: "فئة C (5% أو راكد)", value: counts.C, fill: "var(--chart-4)" },
    ];
  }, [intelligence.items]);

  const turnoverChartConfig = {
    sold: { label: "مبيعات 30 يوم", color: "var(--chart-1)" },
    stock: { label: "المخزون الحالي", color: "var(--chart-3)" },
  } satisfies ChartConfig;

  const abcChartConfig = {
    A: { label: "A", color: "var(--chart-1)" },
    B: { label: "B", color: "var(--chart-2)" },
    C: { label: "C", color: "var(--chart-4)" },
  } satisfies ChartConfig;

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="size-10 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Warehouse className="size-7 text-primary" />
            {t.warehouse.title}
          </h2>
          <p className="text-muted-foreground">{t.warehouse.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadAll()}>
            <RefreshCw className="ml-1 size-4" />
            {t.actions.refresh}
          </Button>
          {canWrite && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (products[0]) setMovProductId(products[0].id);
                setMovementModalOpen(true);
              }}
            >
              <ArrowDownUp className="ml-1 size-4" />
              {t.warehouse.recordMovement}
            </Button>
          )}
          <Button size="sm" asChild>
            <Link href="/dashboard/purchasing">
              <Truck className="ml-1 size-4" />
              {t.nav.purchasing}
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              {t.warehouse.kpi.costValue}
            </p>
            <p className="mt-1 text-xl font-bold">
              {Math.round(intelligence.kpis.totalCostValue).toLocaleString()} {sym}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {intelligence.kpis.totalUnits.toLocaleString()} وحدة في{" "}
              {intelligence.kpis.totalProducts} صنف
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              {t.warehouse.kpi.saleValue}
            </p>
            <p className="mt-1 text-xl font-bold text-primary">
              {Math.round(intelligence.kpis.totalSaleValue).toLocaleString()} {sym}
            </p>
            <p className="mt-1 text-xs text-emerald-600">
              ربح متوقع:{" "}
              {Math.round(intelligence.kpis.totalPotentialProfit).toLocaleString()}{" "}
              {sym}
            </p>
          </CardContent>
        </Card>
        <Card
          className={cn(
            intelligence.kpis.urgentReorderCount > 0 &&
              "border-amber-500/40 bg-amber-500/5",
          )}
        >
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              {t.warehouse.kpi.urgentAlerts}
            </p>
            <p className="mt-1 text-xl font-bold text-amber-600">
              {intelligence.kpis.urgentReorderCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              منها {intelligence.kpis.outOfStockCount} نافد ·{" "}
              {intelligence.kpis.highDemandAlertCount} طلب عالٍ
            </p>
          </CardContent>
        </Card>
        <Card
          className={cn(
            intelligence.kpis.deadStockCount > 0 &&
              "border-red-500/30 bg-red-500/5",
          )}
        >
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              {t.warehouse.kpi.deadCapital}
            </p>
            <p className="mt-1 text-xl font-bold text-red-600">
              {Math.round(intelligence.kpis.deadStockCapital).toLocaleString()} {sym}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {intelligence.kpis.deadStockCount} راكد ·{" "}
              {intelligence.kpis.slowStockCount} بطيء الحركة
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              {t.warehouse.kpi.turnoverRate}
            </p>
            <p className="mt-1 text-xl font-bold">
              {intelligence.kpis.averageTurnover30d}×
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              تحديث تحليلي حي من الفواتير
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="reorder" className="gap-1.5">
              <Sparkles className="size-4" />
              {t.warehouse.tabs.reorder}
              {intelligence.kpis.urgentReorderCount > 0 && (
                <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
                  {intelligence.kpis.urgentReorderCount}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="deadStock" className="gap-1.5">
              <TrendingDown className="size-4" />
              {t.warehouse.tabs.deadStock}
              {intelligence.deadStockItems.length > 0 && (
                <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                  {intelligence.deadStockItems.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="movements" className="gap-1.5">
              <ArrowDownUp className="size-4" />
              {t.warehouse.tabs.movements}
            </TabsTrigger>
            <TabsTrigger value="counts" className="gap-1.5">
              <ClipboardCheck className="size-4" />
              {t.warehouse.tabs.counts}
            </TabsTrigger>
            <TabsTrigger value="analytics" className="gap-1.5">
              <Boxes className="size-4" />
              {t.warehouse.tabs.analytics}
            </TabsTrigger>
          </TabsList>

          {activeTab !== "counts" && activeTab !== "analytics" && (
            <div className="relative w-full md:w-64">
              <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث في المخزون..."
                className="pr-9"
              />
            </div>
          )}
        </div>

        {/* TAB 1: Smart Reorder & High-Demand Alerts */}
        <TabsContent value="reorder" className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "ALL", label: "الكل" },
                { id: "OUT_OF_STOCK", label: t.warehouse.urgency.OUT_OF_STOCK },
                { id: "CRITICAL", label: t.warehouse.urgency.CRITICAL },
                { id: "HIGH_DEMAND", label: t.warehouse.urgency.HIGH_DEMAND },
                { id: "LOW_STOCK", label: t.warehouse.urgency.LOW_STOCK },
              ] as const
            ).map((pill) => (
              <Button
                key={pill.id}
                type="button"
                size="sm"
                variant={urgencyFilter === pill.id ? "default" : "outline"}
                onClick={() => setUrgencyFilter(pill.id)}
              >
                {pill.label}
              </Button>
            ))}
          </div>

          {filteredAlerts.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <CheckCircle2 className="size-12 text-emerald-500/70" />
                <p className="mt-3 text-lg font-semibold">
                  المخزون في حالة ممتازة!
                </p>
                <p className="text-sm text-muted-foreground">
                  لا توجد أصناف دون الحد الأدنى أو مهددة بالنفاد حالياً.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3">
              {filteredAlerts.map((item) => {
                const urgency = item.reorderUrgency!;
                const uStyle = URGENCY_STYLES[urgency];
                const UIcon = uStyle.icon;
                const qty =
                  customOrderQtys[item.product.id] ?? item.suggestedOrderQty;
                const selectedSupId =
                  customOrderSuppliers[item.product.id] ??
                  item.bestSupplier?.supplier.id ??
                  "";
                const altNames = (item.meta?.alternativeProductIds || [])
                  .map((id) => productById.get(id))
                  .filter((p): p is Product => p !== undefined && p.stock > 0);

                return (
                  <Card key={item.product.id} className="overflow-hidden">
                    <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-base">
                            {item.product.name}
                          </h3>
                          <Badge variant="outline" className={uStyle.badge}>
                            <UIcon className="ml-1 size-3" />
                            {t.warehouse.urgency[urgency]}
                          </Badge>
                          {item.meta?.brand && (
                            <Badge variant="secondary" className="text-xs">
                              {item.meta.brand}
                            </Badge>
                          )}
                          {item.meta?.storageLocation && (
                            <span className="text-xs text-muted-foreground">
                              الموقع: {item.meta.storageLocation}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                          <span>
                            المتوفر:{" "}
                            <strong className="text-foreground">
                              {item.product.stock}
                            </strong>{" "}
                            / الحد الأدنى: {item.product.minStock}{" "}
                            {t.products.units[item.product.unit]}
                          </span>
                          <span>
                            معدل السحب:{" "}
                            <strong className="text-foreground">
                              {item.dailyVelocity}
                            </strong>{" "}
                            / يوم (30 يوم: {item.soldQty30d})
                          </span>
                          <span>
                            يكفي تقريباً:{" "}
                            <strong
                              className={cn(
                                item.daysOfStockRemaining !== null &&
                                  item.daysOfStockRemaining <= 5 &&
                                  "text-destructive",
                              )}
                            >
                              {item.daysOfStockRemaining !== null
                                ? `${item.daysOfStockRemaining} يوم`
                                : "غير محدد"}
                            </strong>
                          </span>
                        </div>

                        {altNames.length > 0 && (
                          <p className="text-xs text-emerald-700 dark:text-emerald-400">
                            البدائل المتوفرة بالمخزن:{" "}
                            {altNames
                              .map((a) => `${a.name} (${a.stock})`)
                              .join(" · ")}
                          </p>
                        )}
                      </div>

                      {/* 1-Click Reorder Controls */}
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            الكمية المقترحة
                          </Label>
                          <Input
                            type="number"
                            min={1}
                            className="h-9 w-24"
                            value={qty}
                            onChange={(e) =>
                              setCustomOrderQtys((prev) => ({
                                ...prev,
                                [item.product.id]: Math.max(
                                  1,
                                  parseInt(e.target.value) || 1,
                                ),
                              }))
                            }
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            المورد
                          </Label>
                          <Select
                            value={selectedSupId || "none"}
                            onValueChange={(val) =>
                              setCustomOrderSuppliers((prev) => ({
                                ...prev,
                                [item.product.id]: val === "none" ? "" : val,
                              }))
                            }
                          >
                            <SelectTrigger className="h-9 w-44">
                              <SelectValue placeholder="اختر مورداً" />
                            </SelectTrigger>
                            <SelectContent>
                              {suppliers.length === 0 ? (
                                <SelectItem value="none">
                                  + إضافة مورد عند الطلب
                                </SelectItem>
                              ) : (
                                suppliers
                                  .filter((s) => s.isActive)
                                  .map((sup) => (
                                    <SelectItem key={sup.id} value={sup.id}>
                                      {sup.name}
                                    </SelectItem>
                                  ))
                              )}
                            </SelectContent>
                          </Select>
                        </div>

                        <Button
                          size="sm"
                          className="h-9 gap-1.5"
                          onClick={() =>
                            dispatchInstantSupplierOrder(item, undefined, true)
                          }
                        >
                          <MessageCircle className="size-4" />
                          {t.warehouse.sendWhatsappOrder}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 gap-1.5"
                          onClick={() =>
                            dispatchInstantSupplierOrder(item, undefined, false)
                          }
                        >
                          <Send className="size-4" />
                          حفظ كطلب شراء
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: Dead Stock & Clearance Discounts */}
        <TabsContent value="deadStock" className="space-y-4">
          {filteredDeadStock.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <CheckCircle2 className="size-12 text-emerald-500/70" />
                <p className="mt-3 text-lg font-semibold">
                  لا توجد مواد راكدة حالياً
                </p>
                <p className="text-sm text-muted-foreground">
                  جميع المنتجات المتوفرة تشهد حركة بيع منتظمة.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  الأصناف الراكدة وبطيئة الحركة واقتراحات التخفيض الذكية
                </CardTitle>
                <CardDescription>
                  يقترح النظام نسبة تخفيض مناسبة لتنشيط السيولة مع مراعاة سعر
                  التكلفة.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الصنف</TableHead>
                      <TableHead>الحالة</TableHead>
                      <TableHead>المخزون / رأس المال</TableHead>
                      <TableHead>أيام الركود</TableHead>
                      <TableHead>السعر الحالي / التكلفة</TableHead>
                      <TableHead>السعر المقترح للتخفيض</TableHead>
                      <TableHead>إجراء</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDeadStock.map((item) => {
                      const targetPrice =
                        clearancePrices[item.product.id] ??
                        item.suggestedClearancePrice;
                      return (
                        <TableRow key={item.product.id}>
                          <TableCell>
                            <div className="font-medium">
                              {item.product.name}
                            </div>
                            {item.meta?.brand && (
                              <div className="text-xs text-muted-foreground">
                                {item.meta.brand}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                item.velocityClass === "DEAD"
                                  ? "destructive"
                                  : "secondary"
                              }
                            >
                              {t.warehouse.velocity[item.velocityClass]}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">
                              {item.product.stock}{" "}
                              {t.products.units[item.product.unit]}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {Math.round(item.costValue).toLocaleString()} {sym}
                            </div>
                          </TableCell>
                          <TableCell>
                            {item.daysSinceLastSale !== null
                              ? `${item.daysSinceLastSale} يوم بلا بيع`
                              : "لم يُبع بعد"}
                          </TableCell>
                          <TableCell>
                            <div>
                              {Number(item.product.salePrice).toLocaleString()}{" "}
                              {sym}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              التكلفة:{" "}
                              {Number(item.product.costPrice).toLocaleString()}{" "}
                              {sym}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Input
                                type="number"
                                className="h-8 w-28"
                                value={targetPrice}
                                onChange={(e) =>
                                  setClearancePrices((prev) => ({
                                    ...prev,
                                    [item.product.id]:
                                      parseFloat(e.target.value) || 0,
                                  }))
                                }
                              />
                              <Badge variant="outline" className="text-xs">
                                -{item.suggestedDiscountPercent}%
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell>
                            {canWrite && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={
                                  applyingDiscountId === item.product.id
                                }
                                onClick={() =>
                                  void handleApplyClearanceDiscount(item)
                                }
                              >
                                <Tag className="ml-1 size-3.5" />
                                {t.warehouse.applyDiscount}
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB 3: Stock Movements Ledger */}
        <TabsContent value="movements" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  سجل حركات المخزون التفصيلي
                </CardTitle>
                <CardDescription>
                  توثيق كامل لكل وارد مشتريات، تسوية جرد، تالف، أو تعديل يدوي.
                </CardDescription>
              </div>
              {canWrite && (
                <Button
                  size="sm"
                  onClick={() => {
                    if (products[0]) setMovProductId(products[0].id);
                    setMovementModalOpen(true);
                  }}
                >
                  <Plus className="ml-1 size-4" />
                  {t.warehouse.recordMovement}
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              {filteredMovements.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  لا توجد حركات مسجلة بعد. أي استلام مشتريات أو جرد أو تعديل يدوي
                  سيظهر هنا تلقائياً.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>التاريخ</TableHead>
                      <TableHead>الصنف</TableHead>
                      <TableHead>نوع الحركة</TableHead>
                      <TableHead>التغير</TableHead>
                      <TableHead>الرصيد قبل ← بعد</TableHead>
                      <TableHead>المرجع / الملاحظات</TableHead>
                      <TableHead>بواسطة</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredMovements.map((mov) => (
                      <TableRow key={mov.id}>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(mov.createdAt).toLocaleString(
                            locale === "ar" ? "ar-IQ" : "en-IQ",
                          )}
                        </TableCell>
                        <TableCell className="font-medium">
                          {mov.productName}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {MOVEMENT_LABELS[mov.type]}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              "font-bold",
                              mov.qtyDelta >= 0
                                ? "text-emerald-600"
                                : "text-destructive",
                            )}
                          >
                            {mov.qtyDelta >= 0 ? `+${mov.qtyDelta}` : mov.qtyDelta}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs">
                          {mov.previousStock} ← <strong>{mov.newStock}</strong>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {mov.referenceLabel ? `${mov.referenceLabel} — ` : ""}
                          {mov.notes || "—"}
                        </TableCell>
                        <TableCell className="text-xs">{mov.performedBy}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: Periodic & Surprise Stock Counts */}
        <TabsContent value="counts" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {stockCounts.length > 0 && (
                <Select
                  value={activeCount?.id || ""}
                  onValueChange={setActiveCountId}
                >
                  <SelectTrigger className="w-64">
                    <SelectValue placeholder="اختر جلسة جرد" />
                  </SelectTrigger>
                  <SelectContent>
                    {stockCounts.map((cnt) => (
                      <SelectItem key={cnt.id} value={cnt.id}>
                        {cnt.countNumber} (
                        {cnt.type === "PERIODIC"
                          ? "دوري"
                          : cnt.type === "SURPRISE"
                            ? "مفاجئ"
                            : "جزئي"}
                        ) — {cnt.status === "COMPLETED" ? "معتمد" : "مسودة"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {canWrite && (
              <Button onClick={() => setNewCountModalOpen(true)}>
                <Plus className="ml-1 size-4" />
                {t.warehouse.newStockCount}
              </Button>
            )}
          </div>

          {!activeCount ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <ClipboardCheck className="size-12 text-muted-foreground/50" />
                <p className="mt-3 text-lg font-semibold">
                  ابدأ أول جلسة جرد دوري أو مفاجئ
                </p>
                <p className="text-sm text-muted-foreground">
                  يدعم المسح السريع بالباركود، مقارنة الرصيد الفعلي بالنظام،
                  واعتماد الفروقات تلقائياً.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    {activeCount.countNumber}
                    <Badge
                      variant={
                        activeCount.status === "COMPLETED"
                          ? "default"
                          : "secondary"
                      }
                    >
                      {activeCount.status === "COMPLETED"
                        ? "معتمد ومسوّى"
                        : "قيد التنفيذ"}
                    </Badge>
                  </CardTitle>
                  <CardDescription>
                    صافي قيمة الفروقات:{" "}
                    <strong
                      className={cn(
                        activeCount.totalVarianceValue < 0
                          ? "text-destructive"
                          : activeCount.totalVarianceValue > 0
                            ? "text-emerald-600"
                            : "",
                      )}
                    >
                      {Math.round(
                        activeCount.totalVarianceValue,
                      ).toLocaleString()}{" "}
                      {sym}
                    </strong>
                  </CardDescription>
                </div>

                {activeCount.status === "DRAFT" && canWrite && (
                  <div className="flex flex-wrap items-center gap-2">
                    <form
                      onSubmit={handleCountBarcodeScan}
                      className="flex items-center gap-1.5"
                    >
                      <div className="relative">
                        <Barcode className="absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={barcodeScanInput}
                          onChange={(e) => setBarcodeScanInput(e.target.value)}
                          placeholder={t.warehouse.scanBarcodeCount}
                          className="h-9 w-56 pr-8"
                        />
                      </div>
                      <Button type="submit" size="sm" variant="secondary">
                        +1
                      </Button>
                    </form>
                    <Button
                      size="sm"
                      disabled={isFinalizingCount}
                      onClick={() => void handleFinalizeCount()}
                    >
                      {isFinalizingCount ? (
                        <Loader2 className="ml-1 size-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="ml-1 size-4" />
                      )}
                      {t.warehouse.finalizeCount}
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الصنف</TableHead>
                      <TableHead>الموقع</TableHead>
                      <TableHead>رصيد النظام</TableHead>
                      <TableHead>الجرد الفعلي</TableHead>
                      <TableHead>الفرق</TableHead>
                      <TableHead>الأثر المالي</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeCount.items.map((item) => (
                      <TableRow key={item.productId}>
                        <TableCell>
                          <div className="font-medium">{item.productName}</div>
                          {item.barcode && (
                            <div
                              className="text-xs text-muted-foreground"
                              dir="ltr"
                            >
                              {item.barcode}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {item.storageLocation || "—"}
                        </TableCell>
                        <TableCell>{item.systemStock}</TableCell>
                        <TableCell>
                          {activeCount.status === "DRAFT" && canWrite ? (
                            <Input
                              type="number"
                              min={0}
                              className="h-8 w-24"
                              value={item.countedStock}
                              onChange={(e) =>
                                handleCountQtyChange(
                                  item.productId,
                                  parseInt(e.target.value) || 0,
                                )
                              }
                            />
                          ) : (
                            item.countedStock
                          )}
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              "font-semibold",
                              item.variance < 0
                                ? "text-destructive"
                                : item.variance > 0
                                  ? "text-emerald-600"
                                  : "text-muted-foreground",
                            )}
                          >
                            {item.variance > 0
                              ? `+${item.variance}`
                              : item.variance}
                          </span>
                        </TableCell>
                        <TableCell>
                          {Math.round(item.varianceValue).toLocaleString()} {sym}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB 5: Turnover & ABC Analytics */}
        <TabsContent value="analytics" className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  أعلى الأصناف سحباً (30 يوم) مقابل المخزون الحالي
                </CardTitle>
              </CardHeader>
              <CardContent>
                {topTurnoverChartData.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    لا توجد بيانات كافية
                  </p>
                ) : (
                  <ChartContainer
                    config={turnoverChartConfig}
                    className="h-64 w-full"
                  >
                    <BarChart data={topTurnoverChartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Bar dataKey="sold" fill="var(--color-sold)" radius={4} />
                      <Bar
                        dataKey="stock"
                        fill="var(--color-stock)"
                        radius={4}
                      />
                    </BarChart>
                  </ChartContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  تصنيف المخزون ABC (حسب المساهمة في الإيراد)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ChartContainer
                  config={abcChartConfig}
                  className="h-64 w-full"
                >
                  <PieChart>
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Pie
                      data={abcDistribution}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={84}
                    >
                      {abcDistribution.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Pie>
                  </PieChart>
                </ChartContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                تحليل سرعة الدوران والربحية لكل مادة
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>المادة</TableHead>
                    <TableHead>ABC</TableHead>
                    <TableHead>الحركة</TableHead>
                    <TableHead>مبيعات 30ي / 90ي</TableHead>
                    <TableHead>معدل الدوران</TableHead>
                    <TableHead>هامش الربح</TableHead>
                    <TableHead>قيمة المخزون</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {intelligence.items.map((it) => (
                    <TableRow key={it.product.id}>
                      <TableCell className="font-medium">
                        {it.product.name}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            it.abcClass === "A"
                              ? "default"
                              : it.abcClass === "B"
                                ? "secondary"
                                : "outline"
                          }
                        >
                          {it.abcClass}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {t.warehouse.velocity[it.velocityClass]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {it.soldQty30d} / {it.soldQty90d}
                      </TableCell>
                      <TableCell>{it.turnoverRate30d}×</TableCell>
                      <TableCell>{it.profitMarginPercent}%</TableCell>
                      <TableCell>
                        {Math.round(it.costValue).toLocaleString()} {sym}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Quick Supplier Modal (if ordering when no supplier exists) */}
      <ResponsiveModal
        open={quickSupplierOpen}
        onOpenChange={setQuickSupplierOpen}
        title="إضافة مورد سريع لإتمام الطلب"
        description="أدخل بيانات المورد لإرسال أمر الشراء فوراً عبر واتساب."
      >
        <form onSubmit={handleQuickSupplierSave} className="space-y-4">
          <div className="space-y-2">
            <Label>اسم المورد / الشركة</Label>
            <Input
              value={quickSupForm.name}
              onChange={(e) =>
                setQuickSupForm((p) => ({ ...p, name: e.target.value }))
              }
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>رقم الهاتف</Label>
              <Input
                value={quickSupForm.phone}
                onChange={(e) =>
                  setQuickSupForm((p) => ({ ...p, phone: e.target.value }))
                }
                dir="ltr"
                required
              />
            </div>
            <div className="space-y-2">
              <Label>رقم الواتساب (اختياري)</Label>
              <Input
                value={quickSupForm.whatsapp || ""}
                onChange={(e) =>
                  setQuickSupForm((p) => ({ ...p, whatsapp: e.target.value }))
                }
                dir="ltr"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">
              حفظ وإرسال الطلب
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setQuickSupplierOpen(false)}
            >
              {t.actions.cancel}
            </Button>
          </div>
        </form>
      </ResponsiveModal>

      {/* Manual Stock Movement Modal */}
      <ResponsiveModal
        open={movementModalOpen}
        onOpenChange={setMovementModalOpen}
        title={t.warehouse.recordMovement}
        description="تعديل فوري للرصيد الفعلي وتوثيقه في سجل الحركات."
      >
        <form onSubmit={handleSaveManualMovement} className="space-y-4">
          <div className="space-y-2">
            <Label>المنتج</Label>
            <Select value={movProductId} onValueChange={setMovProductId}>
              <SelectTrigger>
                <SelectValue placeholder="اختر المنتج" />
              </SelectTrigger>
              <SelectContent>
                {products.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} (الحالي: {p.stock})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>نوع الحركة</Label>
              <Select
                value={movType}
                onValueChange={(v) => setMovType(v as StockMovementType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ADJUST_MANUAL">تعديل يدوي</SelectItem>
                  <SelectItem value="DAMAGE">تالف / هالك</SelectItem>
                  <SelectItem value="RETURN_IN">مرتجع للمخزن</SelectItem>
                  <SelectItem value="TRANSFER">تحويل مخزني</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {movType === "ADJUST_MANUAL" && (
              <div className="space-y-2">
                <Label>الاتجاه</Label>
                <Select
                  value={movDirection}
                  onValueChange={(v) => setMovDirection(v as "add" | "sub")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="add">إضافة للمخزون (+)</SelectItem>
                    <SelectItem value="sub">خصم من المخزون (-)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label>الكمية</Label>
            <Input
              type="number"
              min={1}
              value={movQty}
              onChange={(e) => setMovQty(parseInt(e.target.value) || 1)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>ملاحظات / السبب</Label>
            <Textarea
              rows={2}
              value={movNotes}
              onChange={(e) => setMovNotes(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1" disabled={isSavingMovement}>
              {isSavingMovement ? t.messages.loading : t.actions.save}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setMovementModalOpen(false)}
            >
              {t.actions.cancel}
            </Button>
          </div>
        </form>
      </ResponsiveModal>

      {/* Start Stock Count Modal */}
      <ResponsiveModal
        open={newCountModalOpen}
        onOpenChange={setNewCountModalOpen}
        title={t.warehouse.newStockCount}
        description="سيتم تحميل أرصدة النظام الحالية لمطابقتها مع العد الفعلي."
      >
        <form onSubmit={handleStartStockCount} className="space-y-4">
          <div className="space-y-2">
            <Label>نوع الجرد</Label>
            <Select
              value={newCountType}
              onValueChange={(v) => setNewCountType(v as StockCountType)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PERIODIC">جرد دوري شامل</SelectItem>
                <SelectItem value="SURPRISE">جرد مفاجئ</SelectItem>
                <SelectItem value="CYCLE">جرد جزئي / دوري سريع</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>ملاحظات</Label>
            <Textarea
              rows={2}
              value={newCountNotes}
              onChange={(e) => setNewCountNotes(e.target.value)}
              placeholder="مثال: جرد نهاية الشهر لقسم الزيوت..."
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">
              بدء الجرد
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setNewCountModalOpen(false)}
            >
              {t.actions.cancel}
            </Button>
          </div>
        </form>
      </ResponsiveModal>
    </div>
  );
}
