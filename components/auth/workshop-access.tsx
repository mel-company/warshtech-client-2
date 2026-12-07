"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, CheckCircle2, AlertCircle, GitBranch } from "lucide-react";
import { t } from "@/lib/i18n";
import { apiClient } from "@/lib/api";
import {
  FIXED_TENANT_ID,
  getDefaultTenantId,
  isTenantLocked,
} from "@/lib/tenant-config";
import { readWorkshopSubdomain } from "@/lib/workshop-host";
import type { PublicWorkshop } from "@/lib/branch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function WorkshopAccessFields({
  tenantId,
  onTenantId,
  branchId,
  onBranchId,
  onBranchCount,
  disabled,
}: {
  tenantId: string;
  onTenantId: (value: string) => void;
  branchId: string;
  onBranchId: (value: string) => void;
  onBranchCount?: (count: number) => void;
  disabled?: boolean;
}) {
  const [locked, setLocked] = useState(false);
  const [workshop, setWorkshop] = useState<PublicWorkshop | null>(null);
  const [lookupStatus, setLookupStatus] = useState<
    "idle" | "loading" | "found" | "not_found"
  >("idle");
  const branchRef = useRef(branchId);
  branchRef.current = branchId;

  useEffect(() => {
    const host = readWorkshopSubdomain();
    if (host) {
      setLocked(true);
      onTenantId(host);
      return;
    }
    setLocked(isTenantLocked);
    onTenantId(isTenantLocked ? FIXED_TENANT_ID : getDefaultTenantId());
    // Mount-only: the host decides the workshop before the user types.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const key = tenantId.trim().toLowerCase();
    if (!/^[a-z0-9-]+$/.test(key)) {
      setWorkshop(null);
      setLookupStatus("idle");
      onBranchCount?.(0);
      return;
    }

    let cancelled = false;
    setLookupStatus("loading");
    const timer = window.setTimeout(async () => {
      try {
        const data = await apiClient.get<PublicWorkshop>(`/workshops/${key}`);
        if (cancelled) return;
        setWorkshop(data);
        setLookupStatus("found");
        const branches = data.branches ?? [];
        onBranchCount?.(branches.length);
        const current = branchRef.current;
        if (branches.length === 1) {
          onBranchId(branches[0].id);
        } else if (!branches.some((branch) => branch.id === current)) {
          onBranchId("");
        }
      } catch {
        if (!cancelled) {
          setWorkshop(null);
          setLookupStatus("not_found");
          onBranchCount?.(0);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [tenantId, onBranchId, onBranchCount]);

  const branches = workshop?.branches ?? [];

  return (
    <>
      {!locked && (
        <div className="space-y-2">
          <Label htmlFor="tenant">{t("auth.tenant")}</Label>
          <div className="relative">
            <Building2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="tenant"
              type="text"
              placeholder={t("auth.tenantPlaceholder")}
              value={tenantId}
              onChange={(e) => onTenantId(e.target.value)}
              className="pl-4 pr-10 text-left"
              dir="ltr"
              disabled={disabled}
              autoComplete="organization"
            />
          </div>
          {lookupStatus === "found" && workshop ? (
            <p className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{workshop.name}</span>
            </p>
          ) : lookupStatus === "not_found" && tenantId.trim().length >= 2 ? (
            <p className="flex items-center gap-1.5 text-xs text-destructive">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{t("auth.workshopNotFound")}</span>
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">{t("auth.tenantHint")}</p>
          )}
        </div>
      )}

      {locked && workshop && (
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
          <Building2 className="h-4 w-4 shrink-0 text-primary" />
          <span className="font-medium truncate">{workshop.name}</span>
        </div>
      )}

      {branches.length > 1 && (
        <div className="space-y-2">
          <Label>{t("auth.branch")}</Label>
          <Select
            value={branchId || undefined}
            onValueChange={onBranchId}
            disabled={disabled}
          >
            <SelectTrigger className="w-full">
              <GitBranch className="size-4 text-muted-foreground" />
              <SelectValue placeholder={t("auth.branchPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              {branches.map((branch) => (
                <SelectItem key={branch.id} value={branch.id}>
                  {branch.name}
                  {branch.isMain ? ` (${t("auth.mainBranch")})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </>
  );
}
