"use client";

import * as React from "react";
import Link from "next/link";
import {
  Loader2,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";

import { useTranslation } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import apiClient from "@/lib/api";
import { extractListData } from "@/lib/list-response";
import {
  createPurchaseOrder,
  deleteSupplier,
  getPurchaseOrders,
  getSuppliers,
  receivePurchaseOrderGoods,
  saveSupplier,
  WAREHOUSE_UPDATED_EVENT,
} from "@/lib/warehouse-api";
import { purchaseOrderWhatsappMessage, whatsappHref } from "@/lib/whatsapp";
import type {
  Product,
  PurchaseOrder,
  Supplier,
  SupplierFormData,
} from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
import { ConfirmDialog, ResponsiveModal } from "@/components/responsive-modal";

const EMPTY_SUPPLIER: SupplierFormData = {
  name: "",
  phone: "",
  whatsapp: "",
  category: "general",
  paymentTerms: "CASH",
  leadTimeDays: 3,
  rating: 3,
  onTimeRate: 80,
  qualityScore: 80,
  isActive: true,
};

export function PurchasingPage() {
  const { t } = useTranslation();
  const { user, tenant, hasPermission } = useAuth();
  const canWrite = hasPermission("products", "write");
  const sym = t.currency.symbol;

  const [tab, setTab] = React.useState("orders");
  const [isLoading, setIsLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [products, setProducts] = React.useState<Product[]>([]);
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [orders, setOrders] = React.useState<PurchaseOrder[]>([]);

  const [supModal, setSupModal] = React.useState(false);
  const [editingSup, setEditingSup] = React.useState<Supplier | undefined>();
  const [supForm, setSupForm] = React.useState<SupplierFormData>(EMPTY_SUPPLIER);
  const [deletingSup, setDeletingSup] = React.useState<Supplier | undefined>();

  const [poModal, setPoModal] = React.useState(false);
  const [poSupplierId, setPoSupplierId] = React.useState("");
  const [poProductId, setPoProductId] = React.useState("");
  const [poQty, setPoQty] = React.useState(1);
  const [poCost, setPoCost] = React.useState(0);

  const [receivePo, setReceivePo] = React.useState<PurchaseOrder | null>(null);
  const [receiveQty, setReceiveQty] = React.useState<Record<string, number>>({});
  const [isReceiving, setIsReceiving] = React.useState(false);

  const load = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [prodRes, sups, pos] = await Promise.all([
        apiClient.get<{ data: Product[] }>("/products?take=500"),
        getSuppliers(),
        getPurchaseOrders(),
      ]);
      setProducts(extractListData(prodRes));
      setSuppliers(sups);
      setOrders(pos);
    } catch (error) {
      console.error(error);
      toast.error(t.messages.error.fetchFailed);
    } finally {
      setIsLoading(false);
    }
  }, [t.messages.error.fetchFailed]);

  React.useEffect(() => {
    void load();
    const onWh = () => {
      void load();
    };
    window.addEventListener(WAREHOUSE_UPDATED_EVENT, onWh);
    return () => window.removeEventListener(WAREHOUSE_UPDATED_EVENT, onWh);
  }, [load]);

  const filteredOrders = React.useMemo(() => {
    if (!search.trim()) return orders;
    const q = search.toLowerCase();
    return orders.filter(
      (o) =>
        o.poNumber.toLowerCase().includes(q) ||
        o.supplierName.toLowerCase().includes(q),
    );
  }, [orders, search]);

  const filteredSuppliers = React.useMemo(() => {
    if (!search.trim()) return suppliers;
    const q = search.toLowerCase();
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) || s.phone.toLowerCase().includes(q),
    );
  }, [suppliers, search]);

  const openSupForm = (sup?: Supplier) => {
    setEditingSup(sup);
    if (sup) {
      setSupForm({
        name: sup.name,
        phone: sup.phone,
        whatsapp: sup.whatsapp || "",
        contactName: sup.contactName || "",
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
      setSupForm(EMPTY_SUPPLIER);
    }
    setSupModal(true);
  };

  const handleSaveSup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supForm.name.trim() || !supForm.phone.trim()) {
      toast.error(t.validation.required);
      return;
    }
    try {
      await saveSupplier(
        { ...supForm, whatsapp: supForm.whatsapp || supForm.phone },
        editingSup?.id,
      );
      toast.success(editingSup ? "تم التحديث" : "تم إضافة المورد");
      setSupModal(false);
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    }
  };

  const openPoModal = () => {
    if (suppliers.length === 0) {
      toast.info("أضف مورداً أولاً");
      setTab("suppliers");
      openSupForm();
      return;
    }
    if (products.length === 0) {
      toast.info("أضف منتجات أولاً من شاشة المنتجات");
      return;
    }
    const sup = suppliers.find((s) => s.isActive) || suppliers[0];
    const prod = products[0];
    setPoSupplierId(sup.id);
    setPoProductId(prod.id);
    setPoQty(Math.max(1, Number(prod.minStock) || 5));
    setPoCost(Number(prod.costPrice) || 0);
    setPoModal(true);
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    const supplier = suppliers.find((s) => s.id === poSupplierId);
    const product = products.find((p) => p.id === poProductId);
    if (!supplier || !product || poQty < 1) {
      toast.error("اختر المورد والصنف والكمية");
      return;
    }
    try {
      const po = await createPurchaseOrder({
        supplier,
        items: [
          {
            productId: product.id,
            productName: product.name,
            barcode: product.barcode,
            unit: product.unit,
            orderedQty: poQty,
            unitCost: poCost,
          },
        ],
        stage: "SENT",
        requestedBy: user?.name || "المشتريات",
        actorRole: "WAREHOUSE",
        sentVia: "WHATSAPP",
      });
      toast.success(`تم إنشاء ${po.poNumber}`);
      setPoModal(false);
      await load();

      const msg = purchaseOrderWhatsappMessage({
        workshopName: tenant?.name,
        poNumber: po.poNumber,
        supplierName: supplier.name,
        items: [
          {
            name: product.name,
            qty: poQty,
            unit: t.products.units[product.unit],
            unitCost: poCost,
          },
        ],
        totalAmount: po.totalAmount,
        currency: sym,
        expectedDate: po.expectedDeliveryDate,
      });
      const href = whatsappHref(supplier.whatsapp || supplier.phone, msg);
      if (href) window.open(href, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    }
  };

  const openReceive = (po: PurchaseOrder) => {
    const init: Record<string, number> = {};
    for (const it of po.items) {
      init[it.productId] = Math.max(0, it.orderedQty - it.receivedQty);
    }
    setReceiveQty(init);
    setReceivePo(po);
  };

  const handleReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivePo) return;
    setIsReceiving(true);
    try {
      await receivePurchaseOrderGoods({
        poId: receivePo.id,
        receipts: receivePo.items.map((it) => ({
          productId: it.productId,
          receiveNowQty: receiveQty[it.productId] ?? 0,
          unitCost: it.unitCost,
        })),
        products,
        actorName: user?.name || "المخزن",
        updateCostPrice: true,
      });
      toast.success("تم الاستلام وتحديث المخزون");
      setReceivePo(null);
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    } finally {
      setIsReceiving(false);
    }
  };

  const sendWhatsapp = (po: PurchaseOrder) => {
    const sup = suppliers.find((s) => s.id === po.supplierId);
    const phone = sup?.whatsapp || sup?.phone || po.supplierPhone;
    const msg = purchaseOrderWhatsappMessage({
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
    });
    const href = whatsappHref(phone, msg);
    if (!href) {
      toast.error("رقم المورد غير صالح");
      return;
    }
    window.open(href, "_blank", "noopener,noreferrer");
  };

  const openCount = orders.filter(
    (o) => o.stage !== "RECEIVED" && o.stage !== "CANCELLED",
  ).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {t.purchasing.title}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t.purchasing.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="size-4" />
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/products">
              <Package className="ms-1 size-4" />
              المنتجات
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/warehouse">
              <Warehouse className="ms-1 size-4" />
              المخزن
            </Link>
          </Button>
          {canWrite && (
            <>
              <Button size="sm" variant="outline" onClick={() => openSupForm()}>
                <Plus className="ms-1 size-4" />
                مورد
              </Button>
              <Button size="sm" onClick={openPoModal}>
                <Plus className="ms-1 size-4" />
                طلب شراء
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">الموردين</p>
            <p className="mt-1 text-2xl font-bold">{suppliers.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">طلبات مفتوحة</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{openCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">كل الطلبات</p>
            <p className="mt-1 text-2xl font-bold">{orders.length}</p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="orders">الطلبات</TabsTrigger>
            <TabsTrigger value="suppliers">الموردين</TabsTrigger>
          </TabsList>
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث..."
              className="ps-9"
            />
          </div>
        </div>

        <TabsContent value="orders">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredOrders.length === 0 ? (
            <Card>
              <CardContent className="space-y-3 py-10 text-center">
                <Package className="mx-auto size-8 text-muted-foreground" />
                <p className="text-muted-foreground">لا توجد طلبات شراء بعد</p>
                {canWrite && (
                  <Button onClick={openPoModal}>أنشئ أول طلب</Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((po) => {
                const remaining = po.items.reduce(
                  (s, it) => s + Math.max(0, it.orderedQty - it.receivedQty),
                  0,
                );
                return (
                  <Card key={po.id}>
                    <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold" dir="ltr">
                            {po.poNumber}
                          </span>
                          <Badge variant="outline">
                            {t.purchasing.stages[po.stage]}
                          </Badge>
                        </div>
                        <p className="text-sm">{po.supplierName}</p>
                        <p className="text-xs text-muted-foreground">
                          {po.items.map((i) => i.productName).join(" · ")} ·{" "}
                          {po.totalAmount.toLocaleString()} {sym}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => sendWhatsapp(po)}
                        >
                          <MessageCircle className="ms-1 size-3.5" />
                          واتساب
                        </Button>
                        {canWrite &&
                          po.stage !== "RECEIVED" &&
                          po.stage !== "CANCELLED" &&
                          remaining > 0 && (
                            <Button size="sm" onClick={() => openReceive(po)}>
                              استلام
                            </Button>
                          )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="suppliers">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredSuppliers.length === 0 ? (
            <Card>
              <CardContent className="space-y-3 py-10 text-center">
                <p className="text-muted-foreground">لا يوجد موردين</p>
                {canWrite && (
                  <Button onClick={() => openSupForm()}>أضف مورد</Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الاسم</TableHead>
                      <TableHead>الهاتف</TableHead>
                      <TableHead>الحالة</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSuppliers.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-medium">{s.name}</TableCell>
                        <TableCell dir="ltr">
                          {s.whatsapp || s.phone}
                        </TableCell>
                        <TableCell>
                          <Badge variant={s.isActive ? "default" : "secondary"}>
                            {s.isActive ? "نشط" : "متوقف"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {canWrite && (
                            <div className="flex justify-end gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openSupForm(s)}
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive"
                                onClick={() => setDeletingSup(s)}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      <ResponsiveModal
        open={supModal}
        onOpenChange={setSupModal}
        title={editingSup ? "تعديل مورد" : "مورد جديد"}
      >
        <form onSubmit={handleSaveSup} className="space-y-4">
          <div className="space-y-2">
            <Label>الاسم</Label>
            <Input
              value={supForm.name}
              onChange={(e) =>
                setSupForm((s) => ({ ...s, name: e.target.value }))
              }
            />
          </div>
          <div className="space-y-2">
            <Label>الهاتف / واتساب</Label>
            <PhoneInput
              value={supForm.phone}
              onValueChange={(value) =>
                setSupForm((s) => ({
                  ...s,
                  phone: value,
                  whatsapp: value,
                }))
              }
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">
              حفظ
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSupModal(false)}
            >
              إلغاء
            </Button>
          </div>
        </form>
      </ResponsiveModal>

      <ResponsiveModal
        open={poModal}
        onOpenChange={setPoModal}
        title="طلب شراء بسيط"
        description="مورد + صنف + كمية — ثم واتساب"
      >
        <form onSubmit={handleCreatePo} className="space-y-4">
          <div className="space-y-2">
            <Label>المورد</Label>
            <Select value={poSupplierId} onValueChange={setPoSupplierId}>
              <SelectTrigger className="w-full">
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
          <div className="space-y-2">
            <Label>الصنف</Label>
            <Select
              value={poProductId}
              onValueChange={(id) => {
                setPoProductId(id);
                const p = products.find((x) => x.id === id);
                if (p) setPoCost(Number(p.costPrice) || 0);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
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
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>الكمية</Label>
              <Input
                type="number"
                min={1}
                dir="ltr"
                value={poQty}
                onChange={(e) => setPoQty(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>
            <div className="space-y-2">
              <Label>سعر الوحدة</Label>
              <Input
                type="number"
                min={0}
                dir="ltr"
                value={poCost}
                onChange={(e) => setPoCost(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            الإجمالي: {(poQty * poCost).toLocaleString()} {sym}
          </p>
          <Button type="submit" className="w-full">
            حفظ وإرسال واتساب
          </Button>
        </form>
      </ResponsiveModal>

      <ResponsiveModal
        open={!!receivePo}
        onOpenChange={(open) => !open && setReceivePo(null)}
        title={receivePo ? `استلام ${receivePo.poNumber}` : ""}
      >
        {receivePo && (
          <form onSubmit={handleReceive} className="space-y-4">
            {receivePo.items.map((it) => (
              <div key={it.productId} className="space-y-2 rounded-md border p-3">
                <p className="font-medium">{it.productName}</p>
                <p className="text-xs text-muted-foreground">
                  مطلوب {it.orderedQty} · مستلم {it.receivedQty}
                </p>
                <Label>كمية الاستلام الآن</Label>
                <Input
                  type="number"
                  min={0}
                  dir="ltr"
                  value={receiveQty[it.productId] ?? 0}
                  onChange={(e) =>
                    setReceiveQty((prev) => ({
                      ...prev,
                      [it.productId]: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
              </div>
            ))}
            <Button type="submit" className="w-full" disabled={isReceiving}>
              {isReceiving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                "تأكيد الاستلام"
              )}
            </Button>
          </form>
        )}
      </ResponsiveModal>

      <ConfirmDialog
        open={!!deletingSup}
        onOpenChange={(open) => !open && setDeletingSup(undefined)}
        title="حذف المورد"
        description={`حذف "${deletingSup?.name}"؟`}
        confirmText={t.actions.delete}
        cancelText={t.actions.cancel}
        variant="destructive"
        onConfirm={() => {
          if (!deletingSup) return;
          void (async () => {
            try {
              await deleteSupplier(deletingSup.id);
              toast.success("تم الحذف");
              setDeletingSup(undefined);
              await load();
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
