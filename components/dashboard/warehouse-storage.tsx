"use client";

import * as React from "react";
import {
  ChevronDown,
  ChevronLeft,
  Loader2,
  MapPin,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import {
  createWarehouseLocation,
  createWarehouseSector,
  createWarehouseShelf,
  deleteWarehouseLocation,
  deleteWarehouseSector,
  deleteWarehouseShelf,
  getStorageTree,
  WAREHOUSE_UPDATED_EVENT,
} from "@/lib/warehouse-api";
import type { WarehouseSector } from "@/types";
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
import { ResponsiveModal } from "@/components/responsive-modal";
import { cn } from "@/lib/utils";

type ModalKind = "sector" | "location" | "shelf" | null;

export function WarehouseStoragePanel({ canWrite }: { canWrite: boolean }) {
  const [tree, setTree] = React.useState<WarehouseSector[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [expandedSectors, setExpandedSectors] = React.useState<Set<string>>(
    new Set(),
  );
  const [expandedLocations, setExpandedLocations] = React.useState<Set<string>>(
    new Set(),
  );

  const [modal, setModal] = React.useState<ModalKind>(null);
  const [parentSectorId, setParentSectorId] = React.useState<string | null>(
    null,
  );
  const [parentLocationId, setParentLocationId] = React.useState<string | null>(
    null,
  );
  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [capacity, setCapacity] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const rows = await getStorageTree();
      setTree(rows);
      setExpandedSectors((prev) => {
        if (prev.size > 0) return prev;
        return new Set(rows.slice(0, 3).map((s) => s.id));
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "فشل تحميل أماكن التخزين",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
    const onWh = () => void load();
    window.addEventListener(WAREHOUSE_UPDATED_EVENT, onWh);
    return () => window.removeEventListener(WAREHOUSE_UPDATED_EVENT, onWh);
  }, [load]);

  const totals = React.useMemo(() => {
    let locations = 0;
    let shelves = 0;
    let products = 0;
    for (const sector of tree) {
      locations += sector.locations.length;
      for (const loc of sector.locations) {
        shelves += loc.shelves.length;
        for (const shelf of loc.shelves) {
          products += shelf.productsCount ?? 0;
        }
      }
    }
    return {
      sectors: tree.length,
      locations,
      shelves,
      products,
    };
  }, [tree]);

  const openCreate = (
    kind: ModalKind,
    opts?: { sectorId?: string; locationId?: string },
  ) => {
    setModal(kind);
    setParentSectorId(opts?.sectorId ?? null);
    setParentLocationId(opts?.locationId ?? null);
    setName("");
    setCode("");
    setCapacity("");
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("الاسم مطلوب");
      return;
    }
    setSaving(true);
    try {
      if (modal === "sector") {
        await createWarehouseSector({
          name: name.trim(),
          code: code.trim() || undefined,
        });
        toast.success("تم إنشاء القطاع");
      } else if (modal === "location") {
        if (!parentSectorId) throw new Error("اختر القطاع");
        await createWarehouseLocation({
          sectorId: parentSectorId,
          name: name.trim(),
          code: code.trim() || undefined,
        });
        toast.success("تم إنشاء مكان التخزين");
        setExpandedSectors((prev) => new Set(prev).add(parentSectorId));
      } else if (modal === "shelf") {
        if (!parentLocationId) throw new Error("اختر المكان");
        await createWarehouseShelf({
          locationId: parentLocationId,
          name: name.trim(),
          code: code.trim() || undefined,
          capacity: capacity ? Number(capacity) : undefined,
        });
        toast.success("تم إنشاء الرف");
        setExpandedLocations((prev) => new Set(prev).add(parentLocationId));
      }
      setModal(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "فشل الحفظ");
    } finally {
      setSaving(false);
    }
  };

  const onDeleteSector = async (id: string, label: string) => {
    if (!confirm(`حذف القطاع «${label}» وكل أماكنه ورفوفه؟`)) return;
    try {
      await deleteWarehouseSector(id);
      toast.success("تم الحذف");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "فشل الحذف");
    }
  };

  const onDeleteLocation = async (id: string, label: string) => {
    if (!confirm(`حذف المكان «${label}» وكل رفوفه؟`)) return;
    try {
      await deleteWarehouseLocation(id);
      toast.success("تم الحذف");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "فشل الحذف");
    }
  };

  const onDeleteShelf = async (id: string, label: string) => {
    if (!confirm(`حذف الرف «${label}»؟`)) return;
    try {
      await deleteWarehouseShelf(id);
      toast.success("تم الحذف");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "فشل الحذف");
    }
  };

  const toggle = (
    set: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string,
  ) => {
    set((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const modalTitle =
    modal === "sector"
      ? "قطاع جديد"
      : modal === "location"
        ? "مكان تخزين جديد"
        : modal === "shelf"
          ? "رف جديد"
          : "";

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="قطاعات" value={totals.sectors} />
        <Stat label="أماكن تخزين" value={totals.locations} />
        <Stat label="رفوف" value={totals.shelves} />
        <Stat label="أصناف موزّعة" value={totals.products} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">هيكل المخزن</h2>
          <p className="text-sm text-muted-foreground">
            قطاع ← مكان تخزين ← رف
          </p>
        </div>
        {canWrite ? (
          <Button size="sm" onClick={() => openCreate("sector")}>
            <Plus className="size-4" />
            قطاع جديد
          </Button>
        ) : null}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : tree.length === 0 ? (
        <Card>
          <CardContent className="space-y-3 py-12 text-center">
            <MapPin className="mx-auto size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              لا توجد قطاعات بعد. ابدأ بإنشاء قطاع مثل: زيوت، قطع غيار، إطارات
            </p>
            {canWrite ? (
              <Button onClick={() => openCreate("sector")}>
                <Plus className="size-4" />
                إنشاء أول قطاع
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {tree.map((sector) => {
            const open = expandedSectors.has(sector.id);
            return (
              <Card key={sector.id}>
                <CardHeader className="flex flex-row items-center gap-2 space-y-0 py-3">
                  <button
                    type="button"
                    className="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted"
                    onClick={() => toggle(setExpandedSectors, sector.id)}
                  >
                    {open ? (
                      <ChevronDown className="size-4" />
                    ) : (
                      <ChevronLeft className="size-4" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <CardTitle className="text-base">
                      {sector.name}
                      {sector.code ? (
                        <span className="ms-2 text-xs font-normal text-muted-foreground">
                          ({sector.code})
                        </span>
                      ) : null}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {sector.locations.length} مكان ·{" "}
                      {sector.locations.reduce(
                        (n, l) => n + l.shelves.length,
                        0,
                      )}{" "}
                      رف
                    </p>
                  </div>
                  {canWrite ? (
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          openCreate("location", { sectorId: sector.id })
                        }
                      >
                        <Plus className="size-3.5" />
                        مكان
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() =>
                          void onDeleteSector(sector.id, sector.name)
                        }
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ) : null}
                </CardHeader>
                {open ? (
                  <CardContent className="space-y-2 border-t pt-3">
                    {sector.locations.length === 0 ? (
                      <p className="py-4 text-center text-sm text-muted-foreground">
                        لا أماكن في هذا القطاع
                      </p>
                    ) : (
                      sector.locations.map((loc) => {
                        const locOpen = expandedLocations.has(loc.id);
                        return (
                          <div
                            key={loc.id}
                            className="rounded-lg border bg-muted/20"
                          >
                            <div className="flex items-center gap-2 px-3 py-2">
                              <button
                                type="button"
                                className="inline-flex size-7 items-center justify-center rounded-md hover:bg-muted"
                                onClick={() =>
                                  toggle(setExpandedLocations, loc.id)
                                }
                              >
                                {locOpen ? (
                                  <ChevronDown className="size-3.5" />
                                ) : (
                                  <ChevronLeft className="size-3.5" />
                                )}
                              </button>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium">
                                  {loc.name}
                                  {loc.code ? (
                                    <span className="ms-1 text-xs text-muted-foreground">
                                      ({loc.code})
                                    </span>
                                  ) : null}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {loc.shelves.length} رف
                                </p>
                              </div>
                              {canWrite ? (
                                <div className="flex gap-1">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      openCreate("shelf", {
                                        locationId: loc.id,
                                      })
                                    }
                                  >
                                    <Plus className="size-3.5" />
                                    رف
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="text-destructive"
                                    onClick={() =>
                                      void onDeleteLocation(loc.id, loc.name)
                                    }
                                  >
                                    <Trash2 className="size-4" />
                                  </Button>
                                </div>
                              ) : null}
                            </div>
                            {locOpen ? (
                              <div className="space-y-1 border-t px-3 py-2">
                                {loc.shelves.length === 0 ? (
                                  <p className="py-2 text-center text-xs text-muted-foreground">
                                    لا رفوف هنا بعد
                                  </p>
                                ) : (
                                  loc.shelves.map((shelf) => (
                                    <div
                                      key={shelf.id}
                                      className="flex items-center justify-between gap-2 rounded-md bg-background px-3 py-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-sm font-medium">
                                          {shelf.name}
                                          {shelf.code ? (
                                            <span className="ms-1 text-xs text-muted-foreground">
                                              · {shelf.code}
                                            </span>
                                          ) : null}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                          {shelf.productsCount ?? 0} صنف
                                          {shelf.capacity
                                            ? ` · سعة ${shelf.capacity}`
                                            : ""}
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <Badge variant="secondary">
                                          {shelf.path || shelf.name}
                                        </Badge>
                                        {canWrite ? (
                                          <Button
                                            size="icon"
                                            variant="ghost"
                                            className="text-destructive"
                                            onClick={() =>
                                              void onDeleteShelf(
                                                shelf.id,
                                                shelf.name,
                                              )
                                            }
                                          >
                                            <Trash2 className="size-4" />
                                          </Button>
                                        ) : null}
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                            ) : null}
                          </div>
                        );
                      })
                    )}
                  </CardContent>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      <ResponsiveModal
        open={modal !== null}
        onOpenChange={(open) => {
          if (!open) setModal(null);
        }}
        title={modalTitle}
      >
        <form onSubmit={onSave} className="space-y-4">
          <div className="space-y-2">
            <Label>الاسم</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                modal === "sector"
                  ? "مثال: زيوت"
                  : modal === "location"
                    ? "مثال: غرفة المخزن"
                    : "مثال: رف A-01"
              }
              required
            />
          </div>
          <div className="space-y-2">
            <Label>رمز مختصر (اختياري)</Label>
            <Input
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={
                modal === "sector"
                  ? "OIL"
                  : modal === "location"
                    ? "MAIN"
                    : "A-01"
              }
            />
          </div>
          {modal === "shelf" ? (
            <div className="space-y-2">
              <Label>السعة (اختياري)</Label>
              <Input
                type="number"
                min={0}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder="عدد الأصناف المتوقع"
              />
            </div>
          ) : null}
          <div className="flex gap-2 pt-2">
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              حفظ
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setModal(null)}
            >
              إلغاء
            </Button>
          </div>
        </form>
      </ResponsiveModal>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={cn("mt-1 text-2xl font-bold tabular-nums")}>{value}</p>
      </CardContent>
    </Card>
  );
}
