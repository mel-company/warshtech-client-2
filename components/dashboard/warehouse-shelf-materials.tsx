"use client";

import * as React from "react";
import {
  Loader2,
  Package,
  Printer,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

import {
  assignProductsToShelf,
  autoPlaceProducts,
  ensureWarehouseCodes,
  getShelfProducts,
  getStorageTree,
  getUnassignedProducts,
  getWarehouseShelves,
  unassignProductsFromShelf,
  type ShelfProductRow,
  WAREHOUSE_UPDATED_EVENT,
} from "@/lib/warehouse-api";
import { printProductQrLabel } from "@/lib/print-product-qr";
import { useTranslation } from "@/lib/i18n";
import type { WarehouseSector, WarehouseShelf } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export function WarehouseShelfMaterialsPanel({
  canWrite,
}: {
  canWrite: boolean;
}) {
  const { t } = useTranslation();
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [tree, setTree] = React.useState<WarehouseSector[]>([]);
  const [shelves, setShelves] = React.useState<WarehouseShelf[]>([]);
  const [shelfId, setShelfId] = React.useState<string>("");
  const [pathCode, setPathCode] = React.useState("");
  const [onShelf, setOnShelf] = React.useState<ShelfProductRow[]>([]);
  const [unassigned, setUnassigned] = React.useState<ShelfProductRow[]>([]);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [selectedOnShelf, setSelectedOnShelf] = React.useState<Set<string>>(
    new Set(),
  );
  const [query, setQuery] = React.useState("");

  const load = React.useCallback(async (preferredShelfId?: string) => {
    setLoading(true);
    try {
      const [storage, flatShelves, free] = await Promise.all([
        getStorageTree(),
        getWarehouseShelves(),
        getUnassignedProducts(),
      ]);
      setTree(storage);
      setShelves(flatShelves);
      setUnassigned(free);

      const nextShelfId =
        preferredShelfId ||
        shelfId ||
        flatShelves[0]?.id ||
        "";
      setShelfId(nextShelfId);

      if (nextShelfId) {
        const detail = await getShelfProducts(nextShelfId);
        setOnShelf(detail.products);
        setPathCode(detail.pathCode);
      } else {
        setOnShelf([]);
        setPathCode("");
      }
      setSelected(new Set());
      setSelectedOnShelf(new Set());
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "فشل تحميل مواد الرفوف",
      );
    } finally {
      setLoading(false);
    }
  }, [shelfId]);

  React.useEffect(() => {
    void load();
    const onWh = () => void load();
    window.addEventListener(WAREHOUSE_UPDATED_EVENT, onWh);
    return () => window.removeEventListener(WAREHOUSE_UPDATED_EVENT, onWh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSelectShelf = async (id: string) => {
    setShelfId(id);
    setSelectedOnShelf(new Set());
    setLoading(true);
    try {
      const detail = await getShelfProducts(id);
      setOnShelf(detail.products);
      setPathCode(detail.pathCode);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "فشل تحميل الرف");
    } finally {
      setLoading(false);
    }
  };

  const toggleOnShelf = (id: string) => {
    setSelectedOnShelf((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleUnassign = async () => {
    if (!shelfId || selectedOnShelf.size === 0) {
      toast.error("حدد مواد من الرف لإزالتها");
      return;
    }
    if (!confirm(`إزالة ${selectedOnShelf.size} مادة من الرف؟`)) return;
    setBusy(true);
    try {
      const result = await unassignProductsFromShelf(shelfId, [
        ...selectedOnShelf,
      ]);
      toast.success(`تمت إزالة ${result.unassignedCount} مادة من الرف`);
      await load(shelfId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "فشل الإزالة");
    } finally {
      setBusy(false);
    }
  };

  const filteredUnassigned = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return unassigned;
    return unassigned.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.barcode || "").toLowerCase().includes(q),
    );
  }, [unassigned, query]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    const ids = filteredUnassigned.map((p) => p.id);
    const allOn = ids.every((id) => selected.has(id));
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOn) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  };

  const handleAssign = async (regenerateCodes = false) => {
    if (!shelfId) {
      toast.error("اختر رف أولاً");
      return;
    }
    if (selected.size === 0) {
      toast.error("حدد منتجات غير موزّعة");
      return;
    }
    setBusy(true);
    try {
      const result = await assignProductsToShelf(
        shelfId,
        [...selected],
        regenerateCodes,
      );
      toast.success(
        `تم توزيع ${result.assignedCount} مادة — الرمز يبدأ بـ ${result.pathCode}`,
      );
      await load(shelfId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "فشل التوزيع");
    } finally {
      setBusy(false);
    }
  };

  const handleAutoPlace = async () => {
    setBusy(true);
    try {
      await ensureWarehouseCodes();
      const result = await autoPlaceProducts({ limit: 100 });
      if (!result.placed) {
        toast.message("لا توجد مواد بدون رف للتوزيع");
      } else {
        toast.success(`توزيع تلقائي: ${result.placed} مادة برموز مميزة`);
      }
      await load(shelfId || undefined);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "فشل التوزيع التلقائي",
      );
    } finally {
      setBusy(false);
    }
  };

  const printCode = async (row: ShelfProductRow) => {
    try {
      await printProductQrLabel(
        {
          id: row.id,
          name: row.name,
          barcode: row.itemCode || row.barcode || undefined,
          salePrice: row.salePrice,
        },
        t.currency.symbol,
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "تعذر طباعة الملصق",
      );
    }
  };

  if (loading && shelves.length === 0) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-base font-semibold">مواد الرفوف</h2>
          <p className="text-sm text-muted-foreground">
            اختر رف من الشجرة ← ضع المواد أو أزلها — الرمز من مسار الرف
            {pathCode ? (
              <span className="ms-1 font-medium text-foreground" dir="ltr">
                ({pathCode})
              </span>
            ) : null}
          </p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void handleAutoPlace()}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Wand2 className="size-4" />
              )}
              توزيع تلقائي للكل
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy || !shelfId || selectedOnShelf.size === 0}
              onClick={() => void handleUnassign()}
            >
              <Trash2 className="size-4" />
              إزالة من الرف
            </Button>
            <Button
              size="sm"
              disabled={busy || !shelfId || selected.size === 0}
              onClick={() => void handleAssign(false)}
            >
              <Sparkles className="size-4" />
              وضع على الرف + رمز
            </Button>
          </div>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">الرفوف</p>
            <p className="mt-1 text-2xl font-bold">{shelves.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">بدون موقع</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">
              {unassigned.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">على الرف الحالي</p>
            <p className="mt-1 text-2xl font-bold">{onShelf.length}</p>
          </CardContent>
        </Card>
      </div>

      {shelves.length === 0 ? (
        <Card>
          <CardContent className="space-y-2 py-10 text-center text-sm text-muted-foreground">
            <Package className="mx-auto size-8" />
            <p>أنشئ قطاع → مكان → رف من تبويب «أماكن التخزين» أولاً</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[280px_1fr]">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">شجرة الرفوف (مرتّبة)</CardTitle>
            </CardHeader>
            <CardContent className="max-h-[480px] space-y-1 overflow-auto p-2">
              {tree.map((sector) => (
                <div key={sector.id} className="space-y-1">
                  <p className="px-2 pt-2 text-[11px] font-semibold text-muted-foreground">
                    {sector.name}
                    {sector.code ? (
                      <span className="ms-1 font-normal" dir="ltr">
                        ({sector.code})
                      </span>
                    ) : null}
                  </p>
                  {sector.locations.map((loc) => (
                    <div key={loc.id} className="space-y-0.5">
                      <p className="px-3 text-[10px] text-muted-foreground">
                        {loc.name}
                        {loc.code ? (
                          <span className="ms-1" dir="ltr">
                            · {loc.code}
                          </span>
                        ) : null}
                      </p>
                      {loc.shelves.map((shelf) => (
                        <button
                          key={shelf.id}
                          type="button"
                          onClick={() => void onSelectShelf(shelf.id)}
                          className={cn(
                            "flex w-full items-center justify-between rounded-md px-3 py-2 text-start text-sm transition",
                            shelfId === shelf.id
                              ? "bg-primary text-primary-foreground"
                              : "hover:bg-muted",
                          )}
                        >
                          <span className="min-w-0 truncate">
                            <span className="font-medium">
                              {shelf.name}
                            </span>
                            <span
                              className="ms-1 text-xs opacity-80"
                              dir="ltr"
                            >
                              {shelf.code || "—"}
                            </span>
                          </span>
                          <Badge
                            variant={
                              shelfId === shelf.id ? "secondary" : "outline"
                            }
                            className="shrink-0"
                          >
                            {shelf.productsCount ?? 0}
                          </Badge>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm">مواد على هذا الرف</CardTitle>
                  <div className="flex flex-wrap items-center gap-2">
                    {pathCode ? (
                      <Badge variant="outline" dir="ltr">
                        {pathCode}
                      </Badge>
                    ) : null}
                    {canWrite && selectedOnShelf.size > 0 ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void handleUnassign()}
                      >
                        <Trash2 className="size-3.5" />
                        إزالة ({selectedOnShelf.size})
                      </Button>
                    ) : null}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {onShelf.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                    لا مواد على هذا الرف — اختر من «بدون رف» وضعها هنا
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {canWrite ? (
                          <TableHead className="w-10">
                            <Checkbox
                              checked={
                                onShelf.length > 0 &&
                                onShelf.every((p) => selectedOnShelf.has(p.id))
                              }
                              onCheckedChange={() => {
                                const all =
                                  onShelf.length > 0 &&
                                  onShelf.every((p) =>
                                    selectedOnShelf.has(p.id),
                                  );
                                setSelectedOnShelf(
                                  all
                                    ? new Set()
                                    : new Set(onShelf.map((p) => p.id)),
                                );
                              }}
                            />
                          </TableHead>
                        ) : null}
                        <TableHead>المادة</TableHead>
                        <TableHead>الرمز المميز</TableHead>
                        <TableHead>المخزون</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {onShelf.map((p) => (
                        <TableRow
                          key={p.id}
                          className={canWrite ? "cursor-pointer" : undefined}
                          onClick={() => canWrite && toggleOnShelf(p.id)}
                        >
                          {canWrite ? (
                            <TableCell onClick={(e) => e.stopPropagation()}>
                              <Checkbox
                                checked={selectedOnShelf.has(p.id)}
                                onCheckedChange={() => toggleOnShelf(p.id)}
                              />
                            </TableCell>
                          ) : null}
                          <TableCell className="font-medium">{p.name}</TableCell>
                          <TableCell dir="ltr" className="font-mono text-xs">
                            {p.itemCode || p.barcode || "—"}
                          </TableCell>
                          <TableCell>{p.stock}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void printCode(p)}
                            >
                              <Printer className="size-3.5" />
                              QR
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="space-y-3 pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm">
                    مواد بدون رف ({unassigned.length})
                  </CardTitle>
                  {canWrite ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy || selected.size === 0 || !shelfId}
                      onClick={() => void handleAssign(true)}
                    >
                      إعادة توليد الرموز
                    </Button>
                  ) : null}
                </div>
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="بحث في غير الموزّع..."
                />
              </CardHeader>
              <CardContent className="p-0">
                {filteredUnassigned.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                    كل المواد موزّعة على رفوف
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">
                          <Checkbox
                            checked={
                              filteredUnassigned.length > 0 &&
                              filteredUnassigned.every((p) =>
                                selected.has(p.id),
                              )
                            }
                            onCheckedChange={() => toggleAllVisible()}
                          />
                        </TableHead>
                        <TableHead>المادة</TableHead>
                        <TableHead>رمز حالي</TableHead>
                        <TableHead>المخزون</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredUnassigned.map((p) => (
                        <TableRow
                          key={p.id}
                          className="cursor-pointer"
                          onClick={() => toggle(p.id)}
                        >
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selected.has(p.id)}
                              onCheckedChange={() => toggle(p.id)}
                            />
                          </TableCell>
                          <TableCell className="font-medium">{p.name}</TableCell>
                          <TableCell
                            dir="ltr"
                            className="font-mono text-xs text-muted-foreground"
                          >
                            {p.barcode || "سيُولَّد تلقائياً"}
                          </TableCell>
                          <TableCell>{p.stock}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
