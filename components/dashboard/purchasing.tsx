"use client";

import * as React from "react";
import Link from "next/link";
import {
  Award,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  FileDown,
  Loader2,
  MessageCircle,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Star,
  Trash2,
  Truck,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import apiClient from "@/lib/api";
import { extractListData } from "@/lib/list-response";
import { analyzeSuppliers } from "@/lib/warehouse-analytics";
import {
  addPurchaseOrderFollowUpNote,
  advancePurchaseOrderStage,
  createPurchaseOrder,
  deleteSupplier,
  deleteSupplierPrice,
  getPurchaseOrders,
  getSupplierPayments,
  getSupplierPrices,
  getSuppliers,
  receivePurchaseOrderGoods,
  recordSupplierPayment,
  saveSupplier,
  upsertSupplierPrice,
  WAREHOUSE_UPDATED_EVENT,
} from "@/lib/warehouse-api";
import {
  poFollowUpWhatsappMessage,
  purchaseOrderWhatsappMessage,
  whatsappHref,
} from "@/lib/whatsapp";
import type {
  Product,
  PurchaseOrder,
  PurchaseOrderEvent,
  PurchaseOrderStage,
  Supplier,
  SupplierCategory,
  SupplierFormData,
  SupplierPayment,
  SupplierPaymentTerms,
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
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog, ResponsiveModal } from "@/components/responsive-modal";

const STAGE_BADGE_CLASS: Record<PurchaseOrderStage, string> = {
  REQUEST: "bg-slate-500/15 text-slate-700 border-slate-500/30",
  APPROVED: "bg-blue-500/15 text-blue-700 border-blue-500/30",
  SENT: "bg-indigo-500/15 text-indigo-700 border-indigo-500/30",
  CONFIRMED: "bg-cyan-500/15 text-cyan-700 border-cyan-500/30",
  IN_TRANSIT: "bg-amber-500/15 text-amber-700 border-amber-500/30",
  PARTIAL: "bg-orange-500/15 text-orange-700 border-orange-500/30",
  RECEIVED: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
  CANCELLED: "bg-destructive/15 text-destructive border-destructive/30",
};

const ROLE_LABELS: Record<PurchaseOrderEvent["actorRole"], string> = {
  WAREHOUSE: "مسؤول المخزن",
  MANAGEMENT: "الإدارة",
  SUPPLIER: "المورد",
  SYSTEM: "النظام",
};

export function PurchasingPage() {
  const { t, locale } = useTranslation();
  const { user, tenant, hasPermission } = useAuth();
  const canWrite = hasPermission("products", "write");

  const [products, setProducts] = React.useState<Product[]>([]);
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = React.useState<PurchaseOrder[]>([]);
  const [supplierPrices, setSupplierPrices] = React.useState<SupplierProductPrice[]>([]);
  const [payments, setPayments] = React.useState<SupplierPayment[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  const [activeTab, setActiveTab] = React.useState("orders");
  const [stageFilter, setStageFilter] = React.useState<"ALL" | PurchaseOrderStage>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");

  // Supplier modal
  const [supplierModalOpen, setSupplierModalOpen] = React.useState(false);
  const [editingSupplier, setEditingSupplier] = React.useState<Supplier | undefined>();
  const [deletingSupplier, setDeletingSupplier] = React.useState<Supplier | undefined>();
  const [supForm, setSupForm] = React.useState<SupplierFormData>({
    name: "",
    contactName: "",
    phone: "",
    whatsapp: "",
    email: "",
    address: "",
    category: "oils",
    paymentTerms: "CASH",
    leadTimeDays: 2,
    rating: 5,
    onTimeRate: 95,
    qualityScore: 95,
    notes: "",
    isActive: true,
  });

  // New PO modal
  const [poModalOpen, setPoModalOpen] = React.useState(false);
  const [poSupplierId, setPoSupplierId] = React.useState("");
  const [poExpectedDate, setPoExpectedDate] = React.useState("");
  const [poDiscount, setPoDiscount] = React.useState(0);
  const [poNotes, setPoNotes] = React.useState("");
  const [poInitialStage, setPoInitialStage] = React.useState<"REQUEST" | "APPROVED" | "SENT">("SENT");
  const [poItems, setPoItems] = React.useState<
    Array<{ productId: string; orderedQty: number; unitCost: number }>
  >([]);

  // PO Live Follow-Up / Detail modal
  const [detailPoId, setDetailPoId] = React.useState<string | null>(null);
  const [followUpRole, setFollowUpRole] = React.useState<PurchaseOrderEvent["actorRole"]>("WAREHOUSE");
  const [followUpNote, setFollowUpNote] = React.useState("");

  // Receive Goods modal
  const [receivePo, setReceivePo] = React.useState<PurchaseOrder | null>(null);
  const [receiptInputs, setReceiptInputs] = React.useState<
    Record<string, { qty: number; unitCost: number }>
  >({});
  const [updateCostOnReceive, setUpdateCostOnReceive] = React.useState(true);
  const [isReceiving, setIsReceiving] = React.useState(false);

  // Supplier Price quote modal
  const [priceModalOpen, setPriceModalOpen] = React.useState(false);
  const [quoteSupplierId, setQuoteSupplierId] = React.useState("");
  const [quoteProductId, setQuoteProductId] = React.useState("");
  const [quoteUnitCost, setQuoteUnitCost] = React.useState(0);
  const [quoteMinQty, setQuoteMinQty] = React.useState(1);
  const [quoteLeadDays, setQuoteLeadDays] = React.useState(2);

  // Payment modal
  const [paymentModalOpen, setPaymentModalOpen] = React.useState(false);
  const [payPo, setPayPo] = React.useState<PurchaseOrder | null>(null);
  const [paySupplierId, setPaySupplierId] = React.useState("");
  const [payAmount, setPayAmount] = React.useState(0);
  const [payMethod, setPayMethod] = React.useState<SupplierPayment["method"]>("CASH");
  const [payRef, setPayRef] = React.useState("");
  const [payNotes, setPayNotes] = React.useState("");

  const [exportingPoId, setExportingPoId] = React.useState<string | null>(null);

  const loadLocalSlices = React.useCallback(async () => {
    try {
      const [sups, orders, prices, pays] = await Promise.all([
        getSuppliers(),
        getPurchaseOrders(),
        getSupplierPrices(),
        getSupplierPayments(),
      ]);
      setSuppliers(sups);
      setPurchaseOrders(orders);
      setSupplierPrices(prices);
      setPayments(pays);
    } catch (error) {
      console.error(error);
    }
  }, []);

  const loadAll = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const prodRes = await apiClient.get<{ data: Product[] }>("/products?take=500");
      setProducts(extractListData(prodRes));
      await loadLocalSlices();
    } catch (error) {
      console.error(error);
      toast.error(t.messages.error.fetchFailed);
    } finally {
      setIsLoading(false);
    }
  }, [loadLocalSlices, t.messages.error.fetchFailed]);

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

  const productById = React.useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );
  const supplierById = React.useMemo(
    () => new Map(suppliers.map((s) => [s.id, s])),
    [suppliers],
  );

  const supplierAnalytics = React.useMemo(
    () =>
      analyzeSuppliers({
        suppliers,
        purchaseOrders,
        payments,
        supplierPrices,
      }),
    [suppliers, purchaseOrders, payments, supplierPrices],
  );

  const detailPo = React.useMemo(
    () => purchaseOrders.find((p) => p.id === detailPoId) ?? null,
    [purchaseOrders, detailPoId],
  );

  const kpis = React.useMemo(() => {
    const activeOrders = purchaseOrders.filter(
      (o) => o.stage !== "CANCELLED",
    );
    const totalSpend = activeOrders.reduce((s, o) => s + o.totalAmount, 0);
    const openCount = activeOrders.filter((o) => o.stage !== "RECEIVED").length;
    const totalPayables = activeOrders.reduce(
      (s, o) => s + Math.max(0, o.totalAmount - o.paidAmount),
      0,
    );
    const activeSuppliers = suppliers.filter((s) => s.isActive).length;
    return { totalSpend, openCount, totalPayables, activeSuppliers };
  }, [purchaseOrders, suppliers]);

  const filteredOrders = React.useMemo(() => {
    return purchaseOrders.filter((po) => {
      if (stageFilter !== "ALL" && po.stage !== stageFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        po.poNumber.toLowerCase().includes(q) ||
        po.supplierName.toLowerCase().includes(q) ||
        po.items.some((it) => it.productName.toLowerCase().includes(q))
      );
    });
  }, [purchaseOrders, stageFilter, searchQuery]);

  const dueOrders = React.useMemo(
    () =>
      purchaseOrders.filter(
        (po) =>
          po.stage !== "CANCELLED" &&
          po.totalAmount - po.paidAmount > 0,
      ),
    [purchaseOrders],
  );

  const sym = t.currency.symbol;

  const openSupplierForm = (sup?: Supplier) => {
    setEditingSupplier(sup);
    if (sup) {
      setSupForm({
        name: sup.name,
        contactName: sup.contactName || "",
        phone: sup.phone,
        whatsapp: sup.whatsapp || "",
        email: sup.email || "",
        address: sup.address || "",
        category: sup.category,
        paymentTerms: sup.paymentTerms,
        leadTimeDays: sup.leadTimeDays,
        rating: sup.rating,
        onTimeRate: sup.onTimeRate,
        qualityScore: sup.qualityScore,
        notes: sup.notes || "",
        isActive: sup.isActive,
      });
    } else {
      setSupForm({
        name: "",
        contactName: "",
        phone: "",
        whatsapp: "",
        email: "",
        address: "",
        category: "oils",
        paymentTerms: "CASH",
        leadTimeDays: 2,
        rating: 5,
        onTimeRate: 95,
        qualityScore: 95,
        notes: "",
        isActive: true,
      });
    }
    setSupplierModalOpen(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supForm.name.trim() || !supForm.phone.trim()) {
      toast.error(t.validation.required);
      return;
    }
    try {
      await saveSupplier(supForm, editingSupplier?.id);
      toast.success(
        editingSupplier ? t.messages.success.updated : t.messages.success.created,
      );
      setSupplierModalOpen(false);
      setEditingSupplier(undefined);
      await loadLocalSlices();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    }
  };

  const openNewPoModal = () => {
    if (suppliers.length === 0) {
      toast.info("أضف مورداً أولاً قبل إنشاء أمر الشراء");
      openSupplierForm();
      return;
    }
    const defaultSup = suppliers.find((s) => s.isActive) || suppliers[0];
    setPoSupplierId(defaultSup.id);
    setPoExpectedDate(
      new Date(Date.now() + (defaultSup.leadTimeDays || 2) * 86_400_000)
        .toISOString()
        .slice(0, 10),
    );
    setPoDiscount(0);
    setPoNotes("");
    setPoInitialStage("SENT");
    if (products[0]) {
      const quote = supplierPrices.find(
        (sp) => sp.supplierId === defaultSup.id && sp.productId === products[0].id,
      );
      setPoItems([
        {
          productId: products[0].id,
          orderedQty: Math.max(1, products[0].minStock || 5),
          unitCost: quote?.unitCost ?? (Number(products[0].costPrice) || 0),
        },
      ]);
    } else {
      setPoItems([]);
    }
    setPoModalOpen(true);
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    const supplier = supplierById.get(poSupplierId);
    if (!supplier || poItems.length === 0) {
      toast.error("اختر المورد وصنفاً واحداً على الأقل");
      return;
    }
    const validItems = poItems
      .map((line) => {
        const prod = productById.get(line.productId);
        if (!prod || line.orderedQty <= 0) return null;
        return {
          productId: prod.id,
          productName: prod.name,
          barcode: prod.barcode,
          unit: prod.unit,
          orderedQty: line.orderedQty,
          unitCost: line.unitCost,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (validItems.length === 0) {
      toast.error("تأكد من صحة الكميات والأصناف");
      return;
    }

    let po: PurchaseOrder;
    try {
      po = await createPurchaseOrder({
        supplier,
        items: validItems,
        stage: poInitialStage,
        requestedBy: user?.name || "مسؤول المشتريات",
        actorRole: poInitialStage === "APPROVED" ? "MANAGEMENT" : "WAREHOUSE",
        expectedDeliveryDate: poExpectedDate || undefined,
        discount: poDiscount,
        sentVia: poInitialStage === "SENT" ? "WHATSAPP" : "MANUAL",
        notes: poNotes.trim() || undefined,
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
      return;
    }

    toast.success(`تم إنشاء أمر الشراء ${po.poNumber}`);
    setPoModalOpen(false);
    await loadLocalSlices();

    if (poInitialStage === "SENT") {
      const msg = purchaseOrderWhatsappMessage({
        workshopName: tenant?.name,
        poNumber: po.poNumber,
        supplierName: supplier.name,
        items: validItems.map((it) => ({
          name: it.productName,
          qty: it.orderedQty,
          unit: t.products.units[it.unit],
          unitCost: it.unitCost,
        })),
        totalAmount: po.totalAmount,
        currency: sym,
        expectedDate: po.expectedDeliveryDate,
        notes: po.notes,
      });
      const href = whatsappHref(supplier.whatsapp || supplier.phone, msg);
      if (href) window.open(href, "_blank", "noopener,noreferrer");
    }
  };

  const handleSendPoWhatsapp = (po: PurchaseOrder) => {
    const sup = supplierById.get(po.supplierId);
    const phone = sup?.whatsapp || sup?.phone || po.supplierPhone;
    const msg =
      po.stage === "REQUEST" || po.stage === "APPROVED"
        ? purchaseOrderWhatsappMessage({
            workshopName: tenant?.name,
            poNumber: po.poNumber,
            supplierName: po.supplierName,
            items: po.items.map((it) => ({
              name: it.productName,
              qty: it.orderedQty,
              unit: t.products.units[it.unit],
              unitCost: it.unitCost,
            })),
            totalAmount: po.totalAmount,
            currency: sym,
            expectedDate: po.expectedDeliveryDate,
            notes: po.notes,
          })
        : poFollowUpWhatsappMessage({
            workshopName: tenant?.name,
            poNumber: po.poNumber,
            supplierName: po.supplierName,
            stageLabel: t.purchasing.stages[po.stage],
          });

    const href = whatsappHref(phone, msg);
    if (!href) {
      toast.error("رقم هاتف المورد غير صالح لفتح واتساب");
      return;
    }

    void (async () => {
      try {
        if (po.stage === "REQUEST" || po.stage === "APPROVED") {
          await advancePurchaseOrderStage({
            poId: po.id,
            nextStage: "SENT",
            actorName: user?.name || "مسؤول المخزن",
            actorRole: "WAREHOUSE",
            note: "تم إرسال أمر الشراء للمورد عبر واتساب",
            sentVia: "WHATSAPP",
          });
        } else {
          await addPurchaseOrderFollowUpNote({
            poId: po.id,
            actorName: user?.name || "مسؤول المخزن",
            actorRole: "WAREHOUSE",
            note: "تم إرسال رسالة متابعة عبر واتساب للمورد",
          });
        }
        await loadLocalSlices();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : t.messages.error.general,
        );
      }
    })();
    window.open(href, "_blank", "noopener,noreferrer");
  };

  const handleExportPoPdf = async (po: PurchaseOrder) => {
    setExportingPoId(po.id);
    try {
      let logoDataUri: string | null = null;
      if (tenant?.logo) {
        try {
          const res = await fetch(tenant.logo);
          const blob = await res.blob();
          logoDataUri = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
        } catch {
          // ignore logo errors
        }
      }
      const [{ pdf }, { PurchaseOrderPDF }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./purchase-order-pdf"),
      ]);
      const blob = await pdf(
        React.createElement(PurchaseOrderPDF, {
          po,
          currency: sym,
          workshopName: tenant?.name || "",
          workshopLogo: logoDataUri,
          stageLabel: t.purchasing.stages[po.stage],
        }) as any,
      ).toBlob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
    } catch (error) {
      console.error(error);
      toast.error(t.messages.error.general);
    } finally {
      setExportingPoId(null);
    }
  };

  const openReceiveModal = (po: PurchaseOrder) => {
    const init: Record<string, { qty: number; unitCost: number }> = {};
    for (const item of po.items) {
      const remaining = Math.max(0, item.orderedQty - item.receivedQty);
      init[item.productId] = { qty: remaining, unitCost: item.unitCost };
    }
    setReceiptInputs(init);
    setReceivePo(po);
  };

  const handleConfirmReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivePo) return;
    setIsReceiving(true);
    try {
      const receipts = receivePo.items.map((it) => ({
        productId: it.productId,
        receiveNowQty: receiptInputs[it.productId]?.qty ?? 0,
        unitCost: receiptInputs[it.productId]?.unitCost ?? it.unitCost,
      }));
      await receivePurchaseOrderGoods({
        poId: receivePo.id,
        receipts,
        products,
        actorName: user?.name || "مسؤول المخزن",
        updateCostPrice: updateCostOnReceive,
      });
      toast.success("تم استلام البضاعة وتحديث المخزون الفعلي وتسجيل الحركة");
      setReceivePo(null);
      await loadAll();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.saveFailed,
      );
    } finally {
      setIsReceiving(false);
    }
  };

  const handleAddFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailPo || !followUpNote.trim()) return;
    try {
      await addPurchaseOrderFollowUpNote({
        poId: detailPo.id,
        actorName:
          followUpRole === "SUPPLIER"
            ? detailPo.supplierName
            : user?.name || ROLE_LABELS[followUpRole],
        actorRole: followUpRole,
        note: followUpNote.trim(),
      });
      setFollowUpNote("");
      toast.success("تمت إضافة التحديث إلى سجل المتابعة");
      await loadLocalSlices();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    }
  };

  const handleSaveQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteSupplierId || !quoteProductId || quoteUnitCost <= 0) {
      toast.error(t.validation.required);
      return;
    }
    try {
      await upsertSupplierPrice({
        supplierId: quoteSupplierId,
        productId: quoteProductId,
        unitCost: quoteUnitCost,
        minOrderQty: Math.max(1, quoteMinQty),
        leadTimeDays: Math.max(1, quoteLeadDays),
      });
      toast.success("تم حفظ عرض سعر المورد");
      setPriceModalOpen(false);
      await loadLocalSlices();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    }
  };

  const openPaymentModal = (po?: PurchaseOrder, supplierId?: string) => {
    setPayPo(po ?? null);
    setPaySupplierId(po?.supplierId || supplierId || suppliers[0]?.id || "");
    const remaining = po ? Math.max(0, po.totalAmount - po.paidAmount) : 0;
    setPayAmount(remaining);
    setPayMethod("CASH");
    setPayRef("");
    setPayNotes("");
    setPaymentModalOpen(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paySupplierId || payAmount <= 0) {
      toast.error(t.validation.required);
      return;
    }
    try {
      await recordSupplierPayment({
        supplierId: paySupplierId,
        purchaseOrderId: payPo?.id,
        amount: payAmount,
        method: payMethod,
        reference: payRef.trim() || undefined,
        notes: payNotes.trim() || undefined,
        paidBy: user?.name || "المحاسب",
      });
      toast.success("تم تسجيل الدفعة للمورد");
      setPaymentModalOpen(false);
      await loadLocalSlices();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
      return;
    }
  };

  // Price Matrix grouped by product
  const priceMatrixRows = React.useMemo(() => {
    const byProd = new Map<string, SupplierProductPrice[]>();
    for (const sp of supplierPrices) {
      const list = byProd.get(sp.productId) ?? [];
      list.push(sp);
      byProd.set(sp.productId, list);
    }
    return [...byProd.entries()].map(([productId, quotes]) => {
      const product = productById.get(productId);
      const sorted = [...quotes].sort((a, b) => a.unitCost - b.unitCost);
      const cheapestCost = sorted[0]?.unitCost ?? 0;
      return { productId, product, quotes: sorted, cheapestCost };
    });
  }, [supplierPrices, productById]);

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
            <Truck className="size-7 text-primary" />
            {t.purchasing.title}
          </h2>
          <p className="text-muted-foreground">{t.purchasing.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadAll()}>
            <RefreshCw className="ml-1 size-4" />
            {t.actions.refresh}
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/warehouse">
              <Warehouse className="ml-1 size-4" />
              {t.nav.warehouse}
            </Link>
          </Button>
          {canWrite && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => openSupplierForm()}
              >
                <Plus className="ml-1 size-4" />
                {t.purchasing.newSupplier}
              </Button>
              <Button size="sm" onClick={openNewPoModal}>
                <Plus className="ml-1 size-4" />
                {t.purchasing.newPo}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">إجمالي المشتريات</p>
            <p className="mt-1 text-xl font-bold">
              {Math.round(kpis.totalSpend).toLocaleString()} {sym}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              من {purchaseOrders.length} أمر شراء
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              طلبات وأوامر قيد المتابعة
            </p>
            <p className="mt-1 text-xl font-bold text-primary">
              {kpis.openCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              بانتظار التأكيد أو الاستلام
            </p>
          </CardContent>
        </Card>
        <Card
          className={cn(
            kpis.totalPayables > 0 && "border-amber-500/40 bg-amber-500/5",
          )}
        >
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              المستحقات المالية للموردين
            </p>
            <p className="mt-1 text-xl font-bold text-amber-600">
              {Math.round(kpis.totalPayables).toLocaleString()} {sym}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {dueOrders.length} أوامر بها رصيد متبقٍ
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">الموردون النشطون</p>
            <p className="mt-1 text-xl font-bold">{kpis.activeSuppliers}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {supplierPrices.length} تسعيرة مسجلة للمقارنة
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="orders" className="gap-1.5">
              <PackageCheck className="size-4" />
              {t.purchasing.tabs.orders}
            </TabsTrigger>
            <TabsTrigger value="suppliers" className="gap-1.5">
              <Building2 className="size-4" />
              {t.purchasing.tabs.suppliers}
            </TabsTrigger>
            <TabsTrigger value="prices" className="gap-1.5">
              <Award className="size-4" />
              {t.purchasing.tabs.prices}
            </TabsTrigger>
            <TabsTrigger value="payments" className="gap-1.5">
              <Banknote className="size-4" />
              {t.purchasing.tabs.payments}
            </TabsTrigger>
          </TabsList>

          <div className="relative w-full md:w-64">
            <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث برقم الأمر أو المورد..."
              className="pr-9"
            />
          </div>
        </div>

        {/* TAB 1: Purchase Orders & Live Tracking */}
        <TabsContent value="orders" className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                "ALL",
                "REQUEST",
                "APPROVED",
                "SENT",
                "CONFIRMED",
                "IN_TRANSIT",
                "PARTIAL",
                "RECEIVED",
              ] as const
            ).map((st) => (
              <Button
                key={st}
                size="sm"
                variant={stageFilter === st ? "default" : "outline"}
                onClick={() => setStageFilter(st)}
              >
                {st === "ALL" ? "الكل" : t.purchasing.stages[st]}
              </Button>
            ))}
          </div>

          {filteredOrders.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <Truck className="size-12 text-muted-foreground/50" />
                <p className="mt-3 text-lg font-semibold">
                  لا توجد أوامر شراء حالياً
                </p>
                <p className="text-sm text-muted-foreground">
                  يمكنك إنشاء أمر شراء من هنا أو بضغطة زر من تنبيهات المخزن الذكي.
                </p>
                {canWrite && (
                  <Button className="mt-4" onClick={openNewPoModal}>
                    <Plus className="ml-1 size-4" />
                    {t.purchasing.newPo}
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3">
              {filteredOrders.map((po) => {
                const orderedSum = po.items.reduce(
                  (s, i) => s + i.orderedQty,
                  0,
                );
                const receivedSum = po.items.reduce(
                  (s, i) => s + i.receivedQty,
                  0,
                );
                const remainingPay = Math.max(0, po.totalAmount - po.paidAmount);
                return (
                  <Card key={po.id}>
                    <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-base">
                            {po.poNumber}
                          </span>
                          <Badge
                            variant="outline"
                            className={STAGE_BADGE_CLASS[po.stage]}
                          >
                            {t.purchasing.stages[po.stage]}
                          </Badge>
                          <Badge
                            variant={
                              po.paymentStatus === "PAID"
                                ? "default"
                                : "secondary"
                            }
                          >
                            {t.purchasing.paymentStatuses[po.paymentStatus]}
                          </Badge>
                        </div>
                        <p className="text-sm font-medium">
                          المورد: {po.supplierName}{" "}
                          <span className="text-xs text-muted-foreground" dir="ltr">
                            ({po.supplierPhone})
                          </span>
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span>
                            الأصناف: {po.items.length} ({receivedSum}/{orderedSum}{" "}
                            مستلم)
                          </span>
                          <span>
                            الإجمالي:{" "}
                            <strong className="text-foreground">
                              {po.totalAmount.toLocaleString()} {sym}
                            </strong>
                          </span>
                          {remainingPay > 0 && (
                            <span className="text-amber-600">
                              متبقي للدفع: {remainingPay.toLocaleString()} {sym}
                            </span>
                          )}
                          {po.expectedDeliveryDate && (
                            <span>التسليم المتوقع: {po.expectedDeliveryDate}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canWrite && po.stage === "REQUEST" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              void (async () => {
                                try {
                                  await advancePurchaseOrderStage({
                                    poId: po.id,
                                    nextStage: "APPROVED",
                                    actorName: user?.name || "الإدارة",
                                    actorRole: "MANAGEMENT",
                                    note: "تم اعتماد طلب الشراء من الإدارة",
                                  });
                                  await loadLocalSlices();
                                } catch (error) {
                                  toast.error(
                                    error instanceof Error
                                      ? error.message
                                      : t.messages.error.general,
                                  );
                                }
                              })();
                            }}
                          >
                            <CheckCircle2 className="ml-1 size-4" />
                            اعتماد الإدارة
                          </Button>
                        )}

                        {canWrite &&
                          (po.stage === "REQUEST" ||
                            po.stage === "APPROVED" ||
                            po.stage === "SENT" ||
                            po.stage === "CONFIRMED" ||
                            po.stage === "IN_TRANSIT") && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleSendPoWhatsapp(po)}
                            >
                              <MessageCircle className="ml-1 size-4" />
                              {po.stage === "REQUEST" || po.stage === "APPROVED"
                                ? "إرسال للمورد"
                                : t.purchasing.whatsappFollowUp}
                            </Button>
                          )}

                        {canWrite &&
                          po.stage !== "RECEIVED" &&
                          po.stage !== "CANCELLED" && (
                            <Button
                              size="sm"
                              onClick={() => openReceiveModal(po)}
                            >
                              <PackageCheck className="ml-1 size-4" />
                              {t.purchasing.receiveGoods}
                            </Button>
                          )}

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setDetailPoId(po.id)}
                        >
                          <Clock className="ml-1 size-4" />
                          المتابعة المباشرة ({po.timeline.length})
                        </Button>

                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={exportingPoId === po.id}
                          onClick={() => void handleExportPoPdf(po)}
                        >
                          {exportingPoId === po.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <FileDown className="size-4" />
                          )}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: Suppliers & Performance */}
        <TabsContent value="suppliers" className="space-y-4">
          {supplierAnalytics.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <Building2 className="size-12 text-muted-foreground/50" />
                <p className="mt-3 text-lg font-semibold">
                  لا يوجد موردون مسجلون بعد
                </p>
                <p className="text-sm text-muted-foreground">
                  أضف موردي الزيوت والفلاتر وقطع الغيار لتتبع الأسعار والأداء
                  والدفعات.
                </p>
                {canWrite && (
                  <Button className="mt-4" onClick={() => openSupplierForm()}>
                    <Plus className="ml-1 size-4" />
                    {t.purchasing.newSupplier}
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {supplierAnalytics
                .filter((sa) =>
                  searchQuery.trim()
                    ? sa.supplier.name
                        .toLowerCase()
                        .includes(searchQuery.toLowerCase())
                    : true,
                )
                .map(({ supplier, totalOrders, totalSpend, balanceDue, compositeScore }) => {
                  const wa = whatsappHref(
                    supplier.whatsapp || supplier.phone,
                    `مرحباً ${supplier.name}، تواصل من ${tenant?.name || "الورشة"}`,
                  );
                  return (
                    <Card key={supplier.id}>
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <CardTitle className="text-base">
                              {supplier.name}
                            </CardTitle>
                            <CardDescription>
                              {t.purchasing.categories[supplier.category]} ·{" "}
                              {t.purchasing.paymentTerms[supplier.paymentTerms]}
                            </CardDescription>
                          </div>
                          <Badge
                            variant={
                              compositeScore >= 80 ? "default" : "secondary"
                            }
                          >
                            كفاءة {compositeScore}%
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3 text-sm">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Star className="size-3.5 fill-amber-400 text-amber-400" />
                            {supplier.rating}/5 · التزام {supplier.onTimeRate}%
                          </span>
                          <span>توريد خلال {supplier.leadTimeDays} يوم</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 rounded-md bg-muted/40 p-2.5 text-xs">
                          <div>
                            <p className="text-muted-foreground">المشتريات ({totalOrders})</p>
                            <p className="font-semibold">
                              {Math.round(totalSpend).toLocaleString()} {sym}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">المستحق للدفع</p>
                            <p
                              className={cn(
                                "font-semibold",
                                balanceDue > 0 && "text-amber-600",
                              )}
                            >
                              {Math.round(balanceDue).toLocaleString()} {sym}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {wa && (
                            <Button size="sm" variant="outline" asChild>
                              <a href={wa} target="_blank" rel="noreferrer">
                                <MessageCircle className="ml-1 size-3.5" />
                                واتساب
                              </a>
                            </Button>
                          )}
                          {canWrite && balanceDue > 0 && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                openPaymentModal(undefined, supplier.id)
                              }
                            >
                              <Banknote className="ml-1 size-3.5" />
                              دفعة
                            </Button>
                          )}
                          {canWrite && (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openSupplierForm(supplier)}
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive"
                                onClick={() => setDeletingSupplier(supplier)}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
            </div>
          )}
        </TabsContent>

        {/* TAB 3: Supplier Price Comparison Matrix */}
        <TabsContent value="prices" className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-muted-foreground">
              قارن أسعار الموردين لكل منتج لاختيار أقل تكلفة وأسرع توريد.
            </p>
            {canWrite && (
              <Button
                size="sm"
                onClick={() => {
                  if (suppliers[0]) setQuoteSupplierId(suppliers[0].id);
                  if (products[0]) {
                    setQuoteProductId(products[0].id);
                    setQuoteUnitCost(Number(products[0].costPrice) || 0);
                  }
                  setPriceModalOpen(true);
                }}
              >
                <Plus className="ml-1 size-4" />
                إضافة عرض سعر مورد
              </Button>
            )}
          </div>

          {priceMatrixRows.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                لم يتم تسجيل عروض أسعار للموردين بعد. أضف أسعار الموردين لمقارنتها
                تلقائياً.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>المنتج</TableHead>
                      <TableHead>المورد</TableHead>
                      <TableHead>سعر الوحدة</TableHead>
                      <TableHead>أقل كمية طلب</TableHead>
                      <TableHead>مدة التوريد</TableHead>
                      <TableHead>التقييم</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {priceMatrixRows.flatMap((row) =>
                      row.quotes.map((q, idx) => {
                        const sup = supplierById.get(q.supplierId);
                        const isBest = q.unitCost <= row.cheapestCost;
                        return (
                          <TableRow key={q.id}>
                            <TableCell className="font-medium">
                              {idx === 0
                                ? row.product?.name || q.productId
                                : ""}
                            </TableCell>
                            <TableCell>{sup?.name || "—"}</TableCell>
                            <TableCell>
                              <span className="font-bold">
                                {q.unitCost.toLocaleString()} {sym}
                              </span>{" "}
                              {isBest && (
                                <Badge className="mr-1 bg-emerald-600 text-[10px]">
                                  أفضل سعر
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>{q.minOrderQty}</TableCell>
                            <TableCell>{q.leadTimeDays} يوم</TableCell>
                            <TableCell>
                              {sup ? `${sup.rating}/5 (${sup.onTimeRate}%)` : "—"}
                            </TableCell>
                            <TableCell>
                              {canWrite && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive"
                                  onClick={() => {
                                    void (async () => {
                                      try {
                                        await deleteSupplierPrice(q.id);
                                        await loadLocalSlices();
                                      } catch (error) {
                                        toast.error(
                                          error instanceof Error
                                            ? error.message
                                            : t.messages.error.general,
                                        );
                                      }
                                    })();
                                  }}
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      }),
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB 4: Due Payments / Payables */}
        <TabsContent value="payments" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  أوامر الشراء المستحقة للدفع
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {dueOrders.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    لا توجد مبالغ مستحقة حالياً.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>رقم الأمر</TableHead>
                        <TableHead>المورد</TableHead>
                        <TableHead>المتبقي</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {dueOrders.map((po) => {
                        const rem = Math.max(0, po.totalAmount - po.paidAmount);
                        return (
                          <TableRow key={po.id}>
                            <TableCell className="font-medium">
                              {po.poNumber}
                            </TableCell>
                            <TableCell>{po.supplierName}</TableCell>
                            <TableCell className="font-bold text-amber-600">
                              {rem.toLocaleString()} {sym}
                            </TableCell>
                            <TableCell>
                              {canWrite && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openPaymentModal(po)}
                                >
                                  {t.purchasing.recordPayment}
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">سجل الدفعات المسددة</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {payments.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    لا توجد دفعات مسجلة بعد.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>التاريخ</TableHead>
                        <TableHead>المورد / الأمر</TableHead>
                        <TableHead>المبلغ</TableHead>
                        <TableHead>الطريقة</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payments.map((pay) => (
                        <TableRow key={pay.id}>
                          <TableCell className="text-xs text-muted-foreground">
                            {new Date(pay.paidAt).toLocaleDateString(
                              locale === "ar" ? "ar-IQ" : "en-IQ",
                            )}
                          </TableCell>
                          <TableCell className="text-sm">
                            {supplierById.get(pay.supplierId)?.name || "—"}
                            {pay.poNumber ? ` (${pay.poNumber})` : ""}
                          </TableCell>
                          <TableCell className="font-semibold text-emerald-600">
                            {pay.amount.toLocaleString()} {sym}
                          </TableCell>
                          <TableCell className="text-xs">{pay.method}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Supplier CRUD Modal */}
      <ResponsiveModal
        open={supplierModalOpen}
        onOpenChange={setSupplierModalOpen}
        title={editingSupplier ? "تعديل بيانات المورد" : t.purchasing.newSupplier}
        className="sm:max-w-[620px]"
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>اسم المورد / الشركة</Label>
              <Input
                value={supForm.name}
                onChange={(e) =>
                  setSupForm((p) => ({ ...p, name: e.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label>اسم الشخص المسؤول</Label>
              <Input
                value={supForm.contactName || ""}
                onChange={(e) =>
                  setSupForm((p) => ({ ...p, contactName: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>رقم الهاتف</Label>
              <Input
                value={supForm.phone}
                onChange={(e) =>
                  setSupForm((p) => ({ ...p, phone: e.target.value }))
                }
                dir="ltr"
                required
              />
            </div>
            <div className="space-y-2">
              <Label>رقم الواتساب</Label>
              <Input
                value={supForm.whatsapp || ""}
                onChange={(e) =>
                  setSupForm((p) => ({ ...p, whatsapp: e.target.value }))
                }
                dir="ltr"
              />
            </div>
            <div className="space-y-2">
              <Label>التخصص</Label>
              <Select
                value={supForm.category}
                onValueChange={(v) =>
                  setSupForm((p) => ({ ...p, category: v as SupplierCategory }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(
                    ["oils", "filters", "parts", "chemicals", "general"] as const
                  ).map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {t.purchasing.categories[cat]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>شروط الدفع</Label>
              <Select
                value={supForm.paymentTerms}
                onValueChange={(v) =>
                  setSupForm((p) => ({
                    ...p,
                    paymentTerms: v as SupplierPaymentTerms,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["CASH", "NET_15", "NET_30", "NET_60"] as const).map(
                    (term) => (
                      <SelectItem key={term} value={term}>
                        {t.purchasing.paymentTerms[term]}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>مدة التوريد (أيام)</Label>
              <Input
                type="number"
                min={1}
                value={supForm.leadTimeDays}
                onChange={(e) =>
                  setSupForm((p) => ({
                    ...p,
                    leadTimeDays: parseInt(e.target.value) || 1,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>التقييم (1-5)</Label>
              <Input
                type="number"
                min={1}
                max={5}
                step={0.5}
                value={supForm.rating}
                onChange={(e) =>
                  setSupForm((p) => ({
                    ...p,
                    rating: Math.min(5, Math.max(1, parseFloat(e.target.value) || 5)),
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>نسبة الالتزام بالموعد (%)</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={supForm.onTimeRate}
                onChange={(e) =>
                  setSupForm((p) => ({
                    ...p,
                    onTimeRate: Math.min(100, Math.max(0, parseInt(e.target.value) || 0)),
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>تقييم الجودة (%)</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={supForm.qualityScore}
                onChange={(e) =>
                  setSupForm((p) => ({
                    ...p,
                    qualityScore: Math.min(100, Math.max(0, parseInt(e.target.value) || 0)),
                  }))
                }
              />
            </div>
          </div>
          <div className="flex items-center justify-between rounded-md border p-3">
            <Label>المورد نشط</Label>
            <Switch
              checked={supForm.isActive}
              onCheckedChange={(v) =>
                setSupForm((p) => ({ ...p, isActive: v }))
              }
            />
          </div>
          <div className="space-y-2">
            <Label>ملاحظات</Label>
            <Textarea
              rows={2}
              value={supForm.notes || ""}
              onChange={(e) =>
                setSupForm((p) => ({ ...p, notes: e.target.value }))
              }
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">
              {t.actions.save}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSupplierModalOpen(false)}
            >
              {t.actions.cancel}
            </Button>
          </div>
        </form>
      </ResponsiveModal>

      {/* New Purchase Order Modal */}
      <ResponsiveModal
        open={poModalOpen}
        onOpenChange={setPoModalOpen}
        title={t.purchasing.newPo}
        className="sm:max-w-[700px]"
      >
        <form onSubmit={handleCreatePo} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>المورد</Label>
              <Select value={poSupplierId} onValueChange={setPoSupplierId}>
                <SelectTrigger>
                  <SelectValue placeholder="اختر المورد" />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>التسليم المتوقع</Label>
              <Input
                type="date"
                value={poExpectedDate}
                onChange={(e) => setPoExpectedDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>الإجراء المباشر</Label>
              <Select
                value={poInitialStage}
                onValueChange={(v) =>
                  setPoInitialStage(v as "REQUEST" | "APPROVED" | "SENT")
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="REQUEST">حفظ كطلب شراء</SelectItem>
                  <SelectItem value="APPROVED">اعتماد إداري</SelectItem>
                  <SelectItem value="SENT">إرسال فوري عبر واتساب</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>الأصناف المطلوبة</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  if (!products[0]) return;
                  setPoItems((prev) => [
                    ...prev,
                    {
                      productId: products[0].id,
                      orderedQty: 5,
                      unitCost: Number(products[0].costPrice) || 0,
                    },
                  ]);
                }}
              >
                <Plus className="ml-1 size-3.5" />
                إضافة صنف
              </Button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto rounded-md border p-2">
              {poItems.map((line, idx) => (
                <div
                  key={idx}
                  className="grid gap-2 sm:grid-cols-[1fr_90px_110px_36px] items-center"
                >
                  <Select
                    value={line.productId}
                    onValueChange={(pid) => {
                      const prod = productById.get(pid);
                      const quote = supplierPrices.find(
                        (sp) =>
                          sp.supplierId === poSupplierId && sp.productId === pid,
                      );
                      setPoItems((prev) =>
                        prev.map((it, i) =>
                          i === idx
                            ? {
                                ...it,
                                productId: pid,
                                unitCost:
                                  quote?.unitCost ??
                                  (Number(prod?.costPrice) || 0),
                              }
                            : it,
                        ),
                      );
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {products.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name} (متوفر: {p.stock})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    min={1}
                    placeholder="الكمية"
                    value={line.orderedQty}
                    onChange={(e) =>
                      setPoItems((prev) =>
                        prev.map((it, i) =>
                          i === idx
                            ? { ...it, orderedQty: parseInt(e.target.value) || 1 }
                            : it,
                        ),
                      )
                    }
                  />
                  <Input
                    type="number"
                    min={0}
                    placeholder="التكلفة"
                    value={line.unitCost}
                    onChange={(e) =>
                      setPoItems((prev) =>
                        prev.map((it, i) =>
                          i === idx
                            ? { ...it, unitCost: parseFloat(e.target.value) || 0 }
                            : it,
                        ),
                      )
                    }
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() =>
                      setPoItems((prev) => prev.filter((_, i) => i !== idx))
                    }
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>الخصم</Label>
              <Input
                type="number"
                min={0}
                value={poDiscount}
                onChange={(e) => setPoDiscount(parseFloat(e.target.value) || 0)}
              />
            </div>
            <div className="space-y-2">
              <Label>الإجمالي التقديري</Label>
              <Input
                readOnly
                className="bg-muted font-bold"
                value={`${Math.max(
                  0,
                  poItems.reduce(
                    (s, it) => s + it.orderedQty * it.unitCost,
                    0,
                  ) - poDiscount,
                ).toLocaleString()} ${sym}`}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>ملاحظات للمورد</Label>
            <Textarea
              rows={2}
              value={poNotes}
              onChange={(e) => setPoNotes(e.target.value)}
            />
          </div>

          <div className="flex gap-2">
            <Button type="submit" className="flex-1">
              <Send className="ml-1 size-4" />
              تأكيد أمر الشراء
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPoModalOpen(false)}
            >
              {t.actions.cancel}
            </Button>
          </div>
        </form>
      </ResponsiveModal>

      {/* Live Multi-Party Tracking & Follow-up Modal */}
      <ResponsiveModal
        open={!!detailPo}
        onOpenChange={(open) => !open && setDetailPoId(null)}
        title={detailPo ? `متابعة الأمر ${detailPo.poNumber}` : ""}
        description={
          detailPo
            ? `متابعة مباشرة بين مسؤول المخزن والإدارة والمورد (${detailPo.supplierName})`
            : ""
        }
        className="sm:max-w-[680px]"
      >
        {detailPo && (
          <div className="space-y-4">
            {canWrite &&
              detailPo.stage !== "RECEIVED" &&
              detailPo.stage !== "CANCELLED" && (
                <div className="flex flex-wrap gap-2 rounded-lg border bg-muted/30 p-3">
                  <span className="w-full text-xs font-medium text-muted-foreground">
                    تحديث المرحلة:
                  </span>
                  {(
                    ["APPROVED", "SENT", "CONFIRMED", "IN_TRANSIT", "CANCELLED"] as const
                  ).map((st) => (
                    <Button
                      key={st}
                      size="sm"
                      variant={detailPo.stage === st ? "default" : "outline"}
                      onClick={() => {
                        void (async () => {
                          try {
                            await advancePurchaseOrderStage({
                              poId: detailPo.id,
                              nextStage: st,
                              actorName: user?.name || "المسؤول",
                              actorRole:
                                st === "CONFIRMED" ? "SUPPLIER" : "MANAGEMENT",
                              note: `تم تغيير الحالة إلى: ${t.purchasing.stages[st]}`,
                            });
                            await loadLocalSlices();
                          } catch (error) {
                            toast.error(
                              error instanceof Error
                                ? error.message
                                : t.messages.error.general,
                            );
                          }
                        })();
                      }}
                    >
                      {t.purchasing.stages[st]}
                    </Button>
                  ))}
                </div>
              )}

            {canWrite && (
              <form onSubmit={handleAddFollowUp} className="space-y-2 rounded-lg border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Label className="text-xs">الجهة المسجلة للتحديث:</Label>
                  <Select
                    value={followUpRole}
                    onValueChange={(v) =>
                      setFollowUpRole(v as PurchaseOrderEvent["actorRole"])
                    }
                  >
                    <SelectTrigger className="h-8 w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="WAREHOUSE">مسؤول المخزن</SelectItem>
                      <SelectItem value="MANAGEMENT">الإدارة</SelectItem>
                      <SelectItem value="SUPPLIER">رد/تحديث المورد</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex gap-2">
                  <Input
                    value={followUpNote}
                    onChange={(e) => setFollowUpNote(e.target.value)}
                    placeholder="اكتب ملاحظة متابعة، رقم شحنة، أو تأكيد موعد وصول..."
                  />
                  <Button type="submit" size="sm">
                    إضافة
                  </Button>
                </div>
              </form>
            )}

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {detailPo.timeline.map((ev) => (
                <div key={ev.id} className="rounded-md border p-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">
                        {ROLE_LABELS[ev.actorRole]}
                      </Badge>
                      <span className="font-medium">{ev.actorName}</span>
                    </div>
                    <span className="text-muted-foreground">
                      {new Date(ev.createdAt).toLocaleString(
                        locale === "ar" ? "ar-IQ" : "en-IQ",
                      )}
                    </span>
                  </div>
                  <p className="mt-1 text-sm">{ev.note}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* Goods Receipt Modal */}
      <ResponsiveModal
        open={!!receivePo}
        onOpenChange={(open) => !open && setReceivePo(null)}
        title={receivePo ? `استلام بضاعة — ${receivePo.poNumber}` : ""}
        description="سيتم تحديث المخزون الفعلي وتسجيل حركات الوارد تلقائياً."
        className="sm:max-w-[650px]"
      >
        {receivePo && (
          <form onSubmit={handleConfirmReceive} className="space-y-4">
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {receivePo.items.map((item) => {
                const remaining = Math.max(
                  0,
                  item.orderedQty - item.receivedQty,
                );
                const rec = receiptInputs[item.productId] ?? {
                  qty: remaining,
                  unitCost: item.unitCost,
                };
                return (
                  <div
                    key={item.productId}
                    className="grid gap-2 sm:grid-cols-[1fr_100px_110px] items-center rounded-md border p-2.5"
                  >
                    <div>
                      <p className="font-medium text-sm">{item.productName}</p>
                      <p className="text-xs text-muted-foreground">
                        مطلوب: {item.orderedQty} · مستلم سابقاً: {item.receivedQty}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">الكمية المستلمة</Label>
                      <Input
                        type="number"
                        min={0}
                        max={remaining}
                        value={rec.qty}
                        onChange={(e) =>
                          setReceiptInputs((prev) => ({
                            ...prev,
                            [item.productId]: {
                              ...rec,
                              qty: Math.min(
                                remaining,
                                Math.max(0, parseInt(e.target.value) || 0),
                              ),
                            },
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">سعر التكلفة</Label>
                      <Input
                        type="number"
                        min={0}
                        value={rec.unitCost}
                        onChange={(e) =>
                          setReceiptInputs((prev) => ({
                            ...prev,
                            [item.productId]: {
                              ...rec,
                              unitCost: parseFloat(e.target.value) || 0,
                            },
                          }))
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between rounded-md border p-3">
              <Label className="text-sm">
                تحديث سعر التكلفة في بطاقة المنتج عند الاستلام
              </Label>
              <Switch
                checked={updateCostOnReceive}
                onCheckedChange={setUpdateCostOnReceive}
              />
            </div>

            <div className="flex gap-2">
              <Button type="submit" className="flex-1" disabled={isReceiving}>
                {isReceiving ? (
                  <Loader2 className="ml-1 size-4 animate-spin" />
                ) : (
                  <PackageCheck className="ml-1 size-4" />
                )}
                تأكيد الاستلام وتحديث المخزون
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReceivePo(null)}
              >
                {t.actions.cancel}
              </Button>
            </div>
          </form>
        )}
      </ResponsiveModal>

      {/* Supplier Price Quote Modal */}
      <ResponsiveModal
        open={priceModalOpen}
        onOpenChange={setPriceModalOpen}
        title="إضافة / تحديث عرض سعر مورد"
      >
        <form onSubmit={handleSaveQuote} className="space-y-4">
          <div className="space-y-2">
            <Label>المورد</Label>
            <Select value={quoteSupplierId} onValueChange={setQuoteSupplierId}>
              <SelectTrigger>
                <SelectValue placeholder="اختر المورد" />
              </SelectTrigger>
              <SelectContent>
                {suppliers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>المنتج</Label>
            <Select value={quoteProductId} onValueChange={setQuoteProductId}>
              <SelectTrigger>
                <SelectValue placeholder="اختر المنتج" />
              </SelectTrigger>
              <SelectContent>
                {products.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>سعر الوحدة</Label>
              <Input
                type="number"
                min={0}
                value={quoteUnitCost}
                onChange={(e) =>
                  setQuoteUnitCost(parseFloat(e.target.value) || 0)
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label>أقل كمية</Label>
              <Input
                type="number"
                min={1}
                value={quoteMinQty}
                onChange={(e) =>
                  setQuoteMinQty(parseInt(e.target.value) || 1)
                }
              />
            </div>
            <div className="space-y-2">
              <Label>التوريد (أيام)</Label>
              <Input
                type="number"
                min={1}
                value={quoteLeadDays}
                onChange={(e) =>
                  setQuoteLeadDays(parseInt(e.target.value) || 1)
                }
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">
              {t.actions.save}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPriceModalOpen(false)}
            >
              {t.actions.cancel}
            </Button>
          </div>
        </form>
      </ResponsiveModal>

      {/* Record Supplier Payment Modal */}
      <ResponsiveModal
        open={paymentModalOpen}
        onOpenChange={setPaymentModalOpen}
        title={t.purchasing.recordPayment}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          {!payPo && (
            <div className="space-y-2">
              <Label>المورد</Label>
              <Select value={paySupplierId} onValueChange={setPaySupplierId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>المبلغ ({sym})</Label>
              <Input
                type="number"
                min={1}
                value={payAmount}
                onChange={(e) => setPayAmount(parseFloat(e.target.value) || 0)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>طريقة الدفع</Label>
              <Select
                value={payMethod}
                onValueChange={(v) =>
                  setPayMethod(v as SupplierPayment["method"])
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CASH">نقدي</SelectItem>
                  <SelectItem value="TRANSFER">تحويل بنكي</SelectItem>
                  <SelectItem value="CARD">بطاقة</SelectItem>
                  <SelectItem value="CHECK">شيك</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>رقم المرجع / الإيصال (اختياري)</Label>
            <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>ملاحظات</Label>
            <Textarea
              rows={2}
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">
              تأكيد الدفعة
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPaymentModalOpen(false)}
            >
              {t.actions.cancel}
            </Button>
          </div>
        </form>
      </ResponsiveModal>

      {/* Delete Supplier Confirmation */}
      <ConfirmDialog
        open={!!deletingSupplier}
        onOpenChange={(open) => !open && setDeletingSupplier(undefined)}
        title="حذف المورد"
        description={`هل أنت متأكد من حذف المورد "${deletingSupplier?.name}"؟`}
        confirmText={t.actions.delete}
        cancelText={t.actions.cancel}
        variant="destructive"
        onConfirm={() => {
          if (!deletingSupplier) return;
          void (async () => {
            try {
              await deleteSupplier(deletingSupplier.id);
              toast.success(t.messages.success.deleted);
              setDeletingSupplier(undefined);
              await loadLocalSlices();
            } catch (error) {
              toast.error(
                error instanceof Error
                  ? error.message
                  : t.messages.error.general,
              );
            }
          })();
        }}
      />
    </div>
  );
}
