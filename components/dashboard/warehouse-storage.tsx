"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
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
  ensureWarehouseCodes,
  getStorageTree,
  updateWarehouseLocation,
  updateWarehouseSector,
  updateWarehouseShelf,
  WAREHOUSE_UPDATED_EVENT,
} from "@/lib/warehouse-api";
import type {
  WarehouseLocation,
  WarehouseSector,
  WarehouseShelf,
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
import { ResponsiveModal } from "@/components/responsive-modal";
import { cn } from "@/lib/utils";

type ModalKind = "sector" | "location" | "shelf" | null;
type EditTarget =
  | { kind: "sector"; row: WarehouseSector }
  | { kind: "location"; row: WarehouseLocation }
  | { kind: "shelf"; row: WarehouseShelf }
  | null;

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
  const [editTarget, setEditTarget] = React.useState<EditTarget>(null);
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
  const [reordering, setReordering] = React.useState(false);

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
    return { sectors: tree.length, locations, shelves, products };
  }, [tree]);

  const resetForm = () => {
    setName("");
    setCode("");
    setCapacity("");
  };

  const openCreate = (
    kind: ModalKind,
    opts?: { sectorId?: string; locationId?: string },
  ) => {
    setEditTarget(null);
    setModal(kind);
    setParentSectorId(opts?.sectorId ?? null);
    setParentLocationId(opts?.locationId ?? null);
    resetForm();
  };

  const openEdit = (target: NonNullable<EditTarget>) => {
    setModal(null);
    setEditTarget(target);
    setName(target.row.name);
    setCode(target.row.code || "");
    setCapacity(
      target.kind === "shelf" && target.row.capacity != null
        ? String(target.row.capacity)
        : "",
    );
  };

  const closeForms = () => {
    setModal(null);
    setEditTarget(null);
    resetForm();
  };

  const onSaveCreate = async (e: React.FormEvent) => {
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
        toast.success("تم إنشاء المكان مع رف افتراضي");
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
      closeForms();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "فشل الحفظ");
    } finally {
      setSaving(false);
    }
  };

  const onSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !name.trim()) {
      toast.error("الاسم مطلوب");
      return;
    }
    setSaving(true);
    try {
      if (editTarget.kind === "sector") {
        await updateWarehouseSector(editTarget.row.id, {
          name: name.trim(),
          code: code.trim(),
        });
      } else if (editTarget.kind === "location") {
        await updateWarehouseLocation(editTarget.row.id, {
          name: name.trim(),
          code: code.trim(),
        });
      } else {
        await updateWarehouseShelf(editTarget.row.id, {
          name: name.trim(),
          code: code.trim(),
          capacity: capacity ? Number(capacity) : undefined,
        });
      }
      toast.success("تم التحديث");
      closeForms();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "فشل التحديث");
    } finally {
      setSaving(false);
    }
  };

  const swapSort = async (
    kind: "sector" | "location" | "shelf",
    a: { id: string; sortOrder: number },
    b: { id: string; sortOrder: number },
  ) => {
    setReordering(true);
    try {
      const aOrder = a.sortOrder;
      const bOrder = b.sortOrder;
      // If both stuck at same order, force sequential swap using indices
      const nextA = aOrder === bOrder ? aOrder + 1 : bOrder;
      const nextB = aOrder === bOrder ? aOrder : aOrder;
      if (kind === "sector") {
        await Promise.all([
          updateWarehouseSector(a.id, { sortOrder: nextA }),
          updateWarehouseSector(b.id, { sortOrder: nextB }),
        ]);
      } else if (kind === "location") {
        await Promise.all([
          updateWarehouseLocation(a.id, { sortOrder: nextA }),
          updateWarehouseLocation(b.id, { sortOrder: nextB }),
        ]);
      } else {
        await Promise.all([
          updateWarehouseShelf(a.id, { sortOrder: nextA }),
          updateWarehouseShelf(b.id, { sortOrder: nextB }),
        ]);
      }
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "فشل الترتيب");
    } finally {
      setReordering(false);
    }
  };

  const moveSector = (index: number, dir: -1 | 1) => {
    const other = index + dir;
    if (other < 0 || other >= tree.length) return;
    void swapSort("sector", tree[index], tree[other]);
  };

  const moveLocation = (
    sector: WarehouseSector,
    index: number,
    dir: -1 | 1,
  ) => {
    const list = sector.locations;
    const other = index + dir;
    if (other < 0 || other >= list.length) return;
    void swapSort("location", list[index], list[other]);
  };

  const moveShelf = (
    loc: WarehouseLocation,
    index: number,
    dir: -1 | 1,
  ) => {
    const list = loc.shelves;
    const other = index + dir;
    if (other < 0 || other >= list.length) return;
    void swapSort("shelf", list[index], list[other]);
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

  const onEnsureCodes = async () => {
    setSaving(true);
    try {
      const result = await ensureWarehouseCodes();
      const added = result.shelvesCreated ?? 0;
      toast.success(
        added > 0
          ? `تم إكمال الرموز وإنشاء ${added} رف افتراضي للأماكن الفارغة`
          : "تم إكمال رموز القطاعات والأماكن والرفوف",
      );
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "فشل إكمال الرموز");
    } finally {
      setSaving(false);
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

  const formOpen = modal !== null || editTarget !== null;
  const formTitle = editTarget
    ? editTarget.kind === "sector"
      ? "تعديل القطاع"
      : editTarget.kind === "location"
        ? "تعديل مكان التخزين"
        : "تعديل الرف"
    : modal === "sector"
      ? "قطاع جديد"
      : modal === "location"
        ? "مكان تخزين جديد"
        : modal === "shelf"
          ? "رف جديد"
          : "";

  const showCapacity = modal === "shelf" || editTarget?.kind === "shelf";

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
          <h2 className="text-base font-semibold">هيكل المخزن مرتّب</h2>
          <p className="text-sm text-muted-foreground">
            قطاع ← مكان ← رف — رتّب بالأسهم وعدّل الأسماء والرموز بسهولة
          </p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={saving || tree.length === 0}
              onClick={() => void onEnsureCodes()}
              title="يكمل الرموز وينشئ رف لكل مكان فاضي"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              إكمال الرموز والرفوف
            </Button>
            <Button size="sm" onClick={() => openCreate("sector")}>
              <Plus className="size-4" />
              قطاع جديد
            </Button>
          </div>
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
              ابدأ بقطاع (مثل زيوت) ثم مكان ثم رف — الترتيب يظهر كما تضيفه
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
          {tree.map((sector, sectorIndex) => {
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
                      <span className="me-2 text-xs font-normal text-muted-foreground tabular-nums">
                        {sectorIndex + 1}.
                      </span>
                      {sector.name}
                      {sector.code ? (
                        <span
                          className="ms-2 text-xs font-normal text-muted-foreground"
                          dir="ltr"
                        >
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
                    <div className="flex flex-wrap items-center gap-1">
                      <OrderButtons
                        disabled={reordering}
                        canUp={sectorIndex > 0}
                        canDown={sectorIndex < tree.length - 1}
                        onUp={() => moveSector(sectorIndex, -1)}
                        onDown={() => moveSector(sectorIndex, 1)}
                      />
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
                        onClick={() => openEdit({ kind: "sector", row: sector })}
                      >
                        <Pencil className="size-4" />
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
                        لا أماكن — أضف مكان تخزين ثم رفوفه
                      </p>
                    ) : (
                      sector.locations.map((loc, locIndex) => {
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
                                  <span className="me-1 text-xs text-muted-foreground tabular-nums">
                                    {sectorIndex + 1}.{locIndex + 1}
                                  </span>
                                  {loc.name}
                                  {loc.code ? (
                                    <span
                                      className="ms-1 text-xs text-muted-foreground"
                                      dir="ltr"
                                    >
                                      ({loc.code})
                                    </span>
                                  ) : null}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {loc.shelves.length} رف
                                </p>
                              </div>
                              {canWrite ? (
                                <div className="flex flex-wrap items-center gap-1">
                                  <OrderButtons
                                    disabled={reordering}
                                    canUp={locIndex > 0}
                                    canDown={
                                      locIndex < sector.locations.length - 1
                                    }
                                    onUp={() =>
                                      moveLocation(sector, locIndex, -1)
                                    }
                                    onDown={() =>
                                      moveLocation(sector, locIndex, 1)
                                    }
                                  />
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
                                    onClick={() =>
                                      openEdit({ kind: "location", row: loc })
                                    }
                                  >
                                    <Pencil className="size-4" />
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
                                  <div className="space-y-2 py-3 text-center">
                                    <p className="text-xs text-amber-600">
                                      هذا المكان بلا رف — لن يظهر في قائمة المنتجات
                                    </p>
                                    {canWrite ? (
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
                                        أضف رف الآن
                                      </Button>
                                    ) : null}
                                  </div>
                                ) : (
                                  loc.shelves.map((shelf, shelfIndex) => (
                                    <div
                                      key={shelf.id}
                                      className="flex items-center justify-between gap-2 rounded-md bg-background px-3 py-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-sm font-medium">
                                          <span className="me-1 text-xs text-muted-foreground tabular-nums">
                                            {sectorIndex + 1}.{locIndex + 1}.
                                            {shelfIndex + 1}
                                          </span>
                                          {shelf.name}
                                          {shelf.code ? (
                                            <span
                                              className="ms-1 text-xs text-muted-foreground"
                                              dir="ltr"
                                            >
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
                                      <div className="flex flex-wrap items-center gap-1">
                                        <Badge
                                          variant="secondary"
                                          className="max-w-[160px] truncate"
                                        >
                                          {shelf.path || shelf.name}
                                        </Badge>
                                        {canWrite ? (
                                          <>
                                            <OrderButtons
                                              disabled={reordering}
                                              canUp={shelfIndex > 0}
                                              canDown={
                                                shelfIndex <
                                                loc.shelves.length - 1
                                              }
                                              onUp={() =>
                                                moveShelf(loc, shelfIndex, -1)
                                              }
                                              onDown={() =>
                                                moveShelf(loc, shelfIndex, 1)
                                              }
                                            />
                                            <Button
                                              size="icon"
                                              variant="ghost"
                                              onClick={() =>
                                                openEdit({
                                                  kind: "shelf",
                                                  row: shelf,
                                                })
                                              }
                                            >
                                              <Pencil className="size-4" />
                                            </Button>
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
                                          </>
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
        open={formOpen}
        onOpenChange={(open) => {
          if (!open) closeForms();
        }}
        title={formTitle}
      >
        <form
          onSubmit={editTarget ? onSaveEdit : onSaveCreate}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label>الاسم</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                showCapacity
                  ? "مثال: رف A-01"
                  : modal === "location" || editTarget?.kind === "location"
                    ? "مثال: غرفة المخزن"
                    : "مثال: زيوت"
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
              placeholder={showCapacity ? "A-01" : "OIL"}
            />
            <p className="text-[11px] text-muted-foreground">
              يظهر في مسار الرمز على الباركود: قطاع-مكان-رف
            </p>
          </div>
          {showCapacity ? (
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
            <Button type="button" variant="outline" onClick={closeForms}>
              إلغاء
            </Button>
          </div>
        </form>
      </ResponsiveModal>
    </div>
  );
}

function OrderButtons({
  canUp,
  canDown,
  onUp,
  onDown,
  disabled,
}: {
  canUp: boolean;
  canDown: boolean;
  onUp: () => void;
  onDown: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex">
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-8"
        disabled={disabled || !canUp}
        onClick={onUp}
        title="تحريك لأعلى"
      >
        <ArrowUp className="size-3.5" />
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-8"
        disabled={disabled || !canDown}
        onClick={onDown}
        title="تحريك لأسفل"
      >
        <ArrowDown className="size-3.5" />
      </Button>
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
