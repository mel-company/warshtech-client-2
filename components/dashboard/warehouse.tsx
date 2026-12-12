"use client";

import * as React from "react";
import Link from "next/link";
import {
  Loader2,
  MessageCircle,
  Package,
  Plus,
  RefreshCw,
  Search,
  Truck,
} from "lucide-react";
import { toast } from "sonner";

import { useTranslation } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import apiClient from "@/lib/api";
import { extractListData } from "@/lib/list-response";
import {
  createPurchaseOrder,
  getStockMovements,
  getSupplierPrices,
  getSuppliers,
  recordManualStockAdjustment,
  saveSupplier,
  WAREHOUSE_UPDATED_EVENT,
} from "@/lib/warehouse-api";
import { purchaseOrderWhatsappMessage, whatsappHref } from "@/lib/whatsapp";
import type {
  Product,
  StockMovement,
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
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ResponsiveModal } from "@/components/responsive-modal";
import { WarehouseStoragePanel } from "@/components/dashboard/warehouse-storage";
import { WarehouseShelfMaterialsPanel } from "@/components/dashboard/warehouse-shelf-materials";

type LowStockRow = Product & { need: number };

export function WarehousePage() {
  const { t } = useTranslation();
  const { user, tenant, hasPermission } = useAuth();
  const canWrite = hasPermission("products", "write");
  const sym = t.currency.symbol;

  const [tab, setTab] = React.useState("materials");
  const [isLoading, setIsLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [products, setProducts] = React.useState<Product[]>([]);
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [prices, setPrices] = React.useState<SupplierProductPrice[]>([]);
  const [movements, setMovements] = React.useState<StockMovement[]>([]);

  const [adjustOpen, setAdjustOpen] = React.useState(false);
  const [adjustProduct, setAdjustProduct] = React.useState<Product | null>(null);
  const [adjustQty, setAdjustQty] = React.useState(0);
  const [adjustNote, setAdjustNote] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);

  const [quickSupOpen, setQuickSupOpen] = React.useState(false);
  const [pendingProduct, setPendingProduct] = React.useState<Product | null>(
    null,
  );
  const [supForm, setSupForm] = React.useState<SupplierFormData>({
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
  });

  const load = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [prodRes, sups, movs, pr] = await Promise.all([
        apiClient.get<{ data: Product[] }>("/products?take=500"),
        getSuppliers(),
        getStockMovements(),
        getSupplierPrices(),
      ]);
      setProducts(extractListData(prodRes));
      setSuppliers(sups);
      setMovements(movs);
      setPrices(pr);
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

  const lowStock = React.useMemo(() => {
    const rows: LowStockRow[] = products
      .map((p) => {
        const stock = Number(p.stock) || 0;
        const min = Number(p.minStock) || 0;
        return { ...p, need: Math.max(0, min - stock + min) };
      })
      .filter((p) => (Number(p.stock) || 0) <= (Number(p.minStock) || 0))
      .sort((a, b) => Number(a.stock) - Number(b.stock));

    if (!search.trim()) return rows;
    const q = search.toLowerCase();
    return rows.filter((p) => p.name.toLowerCase().includes(q));
  }, [products, search]);

  const filteredMovements = React.useMemo(() => {
    if (!search.trim()) return movements.slice(0, 50);
    const q = search.toLowerCase();
    return movements
      .filter(
        (m) =>
          m.productName.toLowerCase().includes(q) ||
          m.notes?.toLowerCase().includes(q),
      )
      .slice(0, 50);
  }, [movements, search]);

  const orderFromSupplier = async (product: Product) => {
    if (!canWrite) return;
    const supplier = suppliers.find((s) => s.isActive) || suppliers[0];
    if (!supplier) {
      setPendingProduct(product);
      setQuickSupOpen(true);
      return;
    }

    const quote = prices.find(
      (p) => p.supplierId === supplier.id && p.productId === product.id,
    );
    const qty = Math.max(
      1,
      (Number(product.minStock) || 5) * 2 - (Number(product.stock) || 0),
    );
    const unitCost = quote?.unitCost ?? Number(product.costPrice) ?? 0;

    try {
      const po = await createPurchaseOrder({
        supplier,
        items: [
          {
            productId: product.id,
            productName: product.name,
            barcode: product.barcode,
            unit: product.unit,
            orderedQty: qty,
            unitCost,
          },
        ],
        stage: "SENT",
        requestedBy: user?.name || "المخزن",
        actorRole: "WAREHOUSE",
        sentVia: "WHATSAPP",
      });

      toast.success(`تم إنشاء طلب ${po.poNumber}`);

      const msg = purchaseOrderWhatsappMessage({
        workshopName: tenant?.name,
        poNumber: po.poNumber,
        supplierName: supplier.name,
        items: [
          {
            name: product.name,
            qty,
            unit: t.products.units[product.unit],
            unitCost,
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

  const handleQuickSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supForm.name.trim() || !supForm.phone.trim()) {
      toast.error(t.validation.required);
      return;
    }
    try {
      await saveSupplier(supForm);
      setQuickSupOpen(false);
      const target = pendingProduct;
      setPendingProduct(null);
      await load();
      if (target) await orderFromSupplier(target);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    }
  };

  const openAdjust = (product: Product) => {
    setAdjustProduct(product);
    setAdjustQty(0);
    setAdjustNote("");
    setAdjustOpen(true);
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustProduct || adjustQty === 0) {
      toast.error("أدخل كمية موجبة أو سالبة للتعديل");
      return;
    }
    setIsSaving(true);
    try {
      await recordManualStockAdjustment({
        product: adjustProduct,
        type: "ADJUST_MANUAL",
        qtyDelta: adjustQty,
        performedBy: user?.name || "المخزن",
        notes: adjustNote.trim() || undefined,
      });
      toast.success("تم تحديث المخزون");
      setAdjustOpen(false);
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.warehouse.title}</h1>
          <p className="text-sm text-muted-foreground">{t.warehouse.subtitle}</p>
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
            <Link href="/dashboard/purchasing">
              <Truck className="ms-1 size-4" />
              المشتريات
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">أصناف تحت الحد الأدنى</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">
              {lowStock.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">عدد الأصناف</p>
            <p className="mt-1 text-2xl font-bold">{products.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">بمكان تخزين</p>
            <p className="mt-1 text-2xl font-bold">
              {products.filter((p) => p.shelfId).length}
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="storage">أماكن التخزين</TabsTrigger>
            <TabsTrigger value="materials">مواد الرفوف</TabsTrigger>
            <TabsTrigger value="low">نقص المخزون</TabsTrigger>
            <TabsTrigger value="movements">الحركات</TabsTrigger>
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

        <TabsContent value="storage" className="space-y-3">
          <WarehouseStoragePanel canWrite={canWrite} />
        </TabsContent>

        <TabsContent value="materials" className="space-y-3">
          <WarehouseShelfMaterialsPanel canWrite={canWrite} />
        </TabsContent>

        <TabsContent value="low" className="space-y-3">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : lowStock.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-muted-foreground">
                لا يوجد نقص حالياً — كل الأصناف فوق الحد الأدنى
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">يحتاج إعادة طلب</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الصنف</TableHead>
                      <TableHead>الموقع</TableHead>
                      <TableHead>المخزون</TableHead>
                      <TableHead>الحد الأدنى</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lowStock.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>
                          <div className="font-medium">{p.name}</div>
                        </TableCell>
                        <TableCell className="max-w-[180px] truncate text-xs text-muted-foreground">
                          {p.storagePath || "—"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              Number(p.stock) <= 0 ? "destructive" : "secondary"
                            }
                          >
                            {Number(p.stock)}
                          </Badge>
                        </TableCell>
                        <TableCell>{Number(p.minStock)}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap justify-end gap-1">
                            {canWrite && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openAdjust(p)}
                                >
                                  تعديل
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() => void orderFromSupplier(p)}
                                >
                                  <MessageCircle className="ms-1 size-3.5" />
                                  طلب للمورد
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="movements">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredMovements.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-muted-foreground">
                لا توجد حركات بعد
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>التاريخ</TableHead>
                      <TableHead>الصنف</TableHead>
                      <TableHead>التغيير</TableHead>
                      <TableHead>بعد</TableHead>
                      <TableHead>بواسطة</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredMovements.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(m.createdAt).toLocaleString("ar-IQ")}
                        </TableCell>
                        <TableCell className="font-medium">
                          {m.productName}
                        </TableCell>
                        <TableCell
                          className={
                            m.qtyDelta >= 0 ? "text-emerald-600" : "text-red-600"
                          }
                        >
                          {m.qtyDelta >= 0 ? "+" : ""}
                          {m.qtyDelta}
                        </TableCell>
                        <TableCell>{m.newStock}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {m.performedBy}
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
        open={adjustOpen}
        onOpenChange={setAdjustOpen}
        title="تعديل المخزون"
        description={adjustProduct?.name}
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <div className="space-y-2">
            <Label>الكمية (+ إضافة / − خصم)</Label>
            <Input
              type="number"
              dir="ltr"
              value={adjustQty}
              onChange={(e) => setAdjustQty(Number(e.target.value) || 0)}
            />
            {adjustProduct && (
              <p className="text-xs text-muted-foreground">
                الحالي: {Number(adjustProduct.stock)} →{" "}
                {Math.max(0, Number(adjustProduct.stock) + adjustQty)}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label>ملاحظة (اختياري)</Label>
            <Input
              value={adjustNote}
              onChange={(e) => setAdjustNote(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1" disabled={isSaving}>
              {isSaving ? <Loader2 className="size-4 animate-spin" /> : "حفظ"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setAdjustOpen(false)}
            >
              إلغاء
            </Button>
          </div>
        </form>
      </ResponsiveModal>

      <ResponsiveModal
        open={quickSupOpen}
        onOpenChange={setQuickSupOpen}
        title="أضف مورداً أولاً"
        description="ما عندك مورد — أضف واحد بسرعة ثم نكمّل الطلب"
      >
        <form onSubmit={handleQuickSupplier} className="space-y-4">
          <div className="space-y-2">
            <Label>اسم المورد</Label>
            <Input
              value={supForm.name}
              onChange={(e) =>
                setSupForm((s) => ({ ...s, name: e.target.value }))
              }
            />
          </div>
          <div className="space-y-2">
            <Label>الهاتف / واتساب</Label>
            <Input
              dir="ltr"
              value={supForm.phone}
              onChange={(e) =>
                setSupForm((s) => ({
                  ...s,
                  phone: e.target.value,
                  whatsapp: e.target.value,
                }))
              }
            />
          </div>
          <Button type="submit" className="w-full">
            <Plus className="ms-1 size-4" />
            حفظ وطلب
          </Button>
        </form>
      </ResponsiveModal>
    </div>
  );
}
