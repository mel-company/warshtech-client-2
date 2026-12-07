"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Car,
  Phone,
  KeyRound,
  Loader2,
  Eye,
  EyeOff,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { getPostLoginPath } from "@/lib/pos-access";
import { t } from "@/lib/i18n";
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
import { toast } from "sonner";
import { saveBranchChoice } from "@/lib/branch";
import { WorkshopAccessFields } from "@/components/auth/workshop-access";
import { openWorkshopPath } from "@/lib/workshop-host";

export function UserLoginPage() {
  const router = useRouter();
  const { user, tenant, loginWithDetails, isLoading } = useAuth();
  const [tenantId, setTenantId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [branchCount, setBranchCount] = useState(0);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isLoading || !user) return;
    const path = getPostLoginPath(user);
    if (!openWorkshopPath(tenant?.subdomain || "", path)) {
      router.replace(path);
    }
  }, [isLoading, user, tenant, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);

    const trimmedTenant = tenantId.trim().toLowerCase();
    const trimmedPhone = phone.trim();
    if (
      !trimmedTenant ||
      !trimmedPhone ||
      !password ||
      (branchCount > 1 && !branchId)
    ) {
      setError(
        branchCount > 1 && !branchId
          ? t("auth.branchRequired")
          : t("auth.fillAllFields"),
      );
      setIsSubmitting(false);
      return;
    }
    if (branchId) saveBranchChoice(branchId);

    const result = await loginWithDetails(
      trimmedPhone,
      password,
      trimmedTenant,
      "/user-login",
    );
    if (result.success) {
      toast.success(t("auth.loginSuccess"));
      const subdomain = result.tenant?.subdomain || "";
      const path = getPostLoginPath(result.user ?? null);
      if (!openWorkshopPath(subdomain, path)) {
        router.replace(path);
      }
    } else {
      setError(result.error || t("auth.loginFailed"));
    }
    setIsSubmitting(false);
  };

  const busy = isLoading || isSubmitting;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center mb-4">
            <Car className="w-8 h-8 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">{t("appName")}</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {t("auth.welcomeBack")}
          </p>
        </div>

        <Card className="border-border/50 shadow-lg">
          <CardHeader className="text-center pb-2 space-y-2">
            <div className="flex justify-center">
              <Badge variant="secondary" className="gap-1.5 font-normal">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                {t("auth.staffLoginBadge")}
              </Badge>
            </div>
            <CardTitle className="text-xl">{t("auth.staffLoginTitle")}</CardTitle>
            <CardDescription>{t("auth.staffLoginDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <WorkshopAccessFields
                tenantId={tenantId}
                onTenantId={setTenantId}
                branchId={branchId}
                onBranchId={setBranchId}
                onBranchCount={setBranchCount}
                disabled={busy}
              />
              <div className="space-y-2">
                <Label htmlFor="phone">{t("auth.phone")}</Label>
                <div className="relative">
                  <Phone className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="phone"
                    type="tel"
                    placeholder="07XXXXXXXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="pl-4 pr-10 text-left"
                    dir="ltr"
                    disabled={busy}
                    autoComplete="username"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">{t("auth.password")}</Label>
                <div className="relative">
                  <KeyRound className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10 pr-10 text-left"
                    dir="ltr"
                    disabled={busy}
                    autoComplete="current-password"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute left-1 top-1/2 -translate-y-1/2 h-8 w-8 text-muted-foreground"
                    onClick={() => setShowPassword((prev) => !prev)}
                    disabled={busy}
                    tabIndex={-1}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>

              {error && (
                <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive text-center">
                  {error}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? (
                  <>
                    <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                    {t("common.loading")}
                  </>
                ) : (
                  <>
                    <KeyRound className="ml-2 h-4 w-4" />
                    {t("auth.login")}
                  </>
                )}
              </Button>

              <p className="text-center text-xs text-muted-foreground pt-1">
                {t("auth.staffForgotPasswordHint")}
              </p>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-muted-foreground mt-4">
          <Link
            href="/login"
            className="text-primary hover:underline font-medium"
          >
            {t("auth.adminLoginLink")}
          </Link>
        </p>
      </div>
    </div>
  );
}
