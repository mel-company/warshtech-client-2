"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Car,
  Phone,
  KeyRound,
  ArrowLeft,
  Loader2,
  Eye,
  EyeOff,
  Users,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { getPostLoginPath } from "@/lib/pos-access";
import { t } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import type { AuthUser } from "@/types";
import { saveBranchChoice } from "@/lib/branch";
import { WorkshopAccessFields } from "@/components/auth/workshop-access";
import { openWorkshopPath } from "@/lib/workshop-host";

type AuthStep = "credentials" | "otp";

export function LoginPage() {
  const router = useRouter();
  const {
    user,
    tenant: activeTenant,
    sendOTP,
    verifyOTP,
    loginWithDetails,
    isLoading,
  } = useAuth();
  const [step, setStep] = useState<AuthStep>("credentials");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [tenantId, setTenantId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [branchCount, setBranchCount] = useState(0);
  const [otpTenantId, setOtpTenantId] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isLoading || !user) return;
    const path = getPostLoginPath(user);
    if (!openWorkshopPath(activeTenant?.subdomain || "", path)) {
      router.replace(path);
    }
  }, [isLoading, user, activeTenant, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const tenant = tenantId.trim().toLowerCase();
    const trimmedPhone = phone.trim();
    if (
      !trimmedPhone ||
      !password ||
      !tenant ||
      (branchCount > 1 && !branchId)
    ) {
      setError(
        branchCount > 1 && !branchId
          ? t("auth.branchRequired")
          : t("auth.fillAllFields"),
      );
      return;
    }
    if (branchId) saveBranchChoice(branchId);

    const result = await loginWithDetails(
      trimmedPhone,
      password,
      tenant,
      "/login",
    );
    if (result.success) {
      const subdomain = result.tenant?.subdomain || "";
      const path = getPostLoginPath(result.user ?? null);
      if (!openWorkshopPath(subdomain, path)) router.push(path);
    } else {
      setError(result.error || t("auth.loginFailed"));
    }
  };

  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const tenant = tenantId.trim().toLowerCase();
    const trimmedPhone = phone.trim();
    if (!trimmedPhone || trimmedPhone.length < 10 || !tenant) {
      setError(t("auth.fillAllFields"));
      return;
    }
    if (branchId) saveBranchChoice(branchId);

    const success = await sendOTP(trimmedPhone, tenant);
    if (success) {
      setOtpTenantId(tenant);
      setStep("otp");
    } else {
      setError(t("auth.otpSendFailed"));
    }
  };

  const handleVerifyOTP = async (value: string) => {
    setOtp(value);
    if (value.length === 6) {
      setError("");
      const success = await verifyOTP(phone.trim(), value, otpTenantId);
      if (success) {
        const stored = localStorage.getItem("auth_tenant");
        const subdomain = stored ? JSON.parse(stored).subdomain : "";
        const storedUser = localStorage.getItem("auth_user");
        const loggedUser = storedUser
          ? (JSON.parse(storedUser) as AuthUser)
          : null;
        const path = getPostLoginPath(loggedUser);
        if (!openWorkshopPath(subdomain, path)) router.push(path);
      } else {
        setError(t("auth.invalidOTP"));
        setOtp("");
      }
    }
  };

  const handleBack = () => {
    setStep("credentials");
    setOtpTenantId("");
    setOtp("");
    setError("");
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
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
          <CardHeader className="text-center pb-2">
            <CardTitle className="text-xl">
              {step === "credentials" ? t("auth.login") : t("auth.verifyOTP")}
            </CardTitle>
            <CardDescription>
              {step === "credentials"
                ? t("auth.enterCredentials")
                : t("auth.otpSentTo").replace("{phone}", phone)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {step === "credentials" ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <WorkshopAccessFields
                  tenantId={tenantId}
                  onTenantId={setTenantId}
                  branchId={branchId}
                  onBranchId={setBranchId}
                  onBranchCount={setBranchCount}
                  disabled={isLoading}
                />
                <div className="space-y-2">
                  <Label htmlFor="phone">{t("auth.phone")}</Label>
                  <div className="relative">
                    <Phone className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <PhoneInput
                      id="phone"
                      placeholder="07XXXXXXXX"
                      value={phone}
                      onValueChange={setPhone}
                      className="pl-4 pr-10 text-left"
                      disabled={isLoading}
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
                      disabled={isLoading}
                      autoComplete="current-password"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute left-1 top-1/2 -translate-y-1/2 h-8 w-8 text-muted-foreground"
                      onClick={() => setShowPassword((prev) => !prev)}
                      disabled={isLoading}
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

                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? (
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
                <div className="relative my-4">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-card px-2 text-muted-foreground">
                      {t("auth.or")}
                    </span>
                  </div>
                </div>
                <div className="space-y-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={handleSendOTP}
                    disabled={isLoading}
                  >
                    <Phone className="ml-2 h-4 w-4" />
                    {t("auth.loginWithOTP")}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full"
                    asChild
                  >
                    <Link href="/user-login">
                      <Users className="ml-2 h-4 w-4" />
                      {t("auth.staffLoginLink")}
                    </Link>
                  </Button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={handleBack}
                  className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                  {t("common.back")}
                </button>

                <div className="flex flex-col items-center space-y-4">
                  <Label>{t("auth.enterOTP")}</Label>
                  <InputOTP
                    maxLength={6}
                    value={otp}
                    onChange={(value) => {
                      const digits = value.replace(/\D/g, "").slice(0, 6);
                      handleVerifyOTP(digits);
                    }}
                    disabled={isLoading}
                    dir="ltr"
                    inputMode="numeric"
                    pattern="^[0-9]*$"
                  >
                    <InputOTPGroup>
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />
                      <InputOTPSlot index={3} />
                      <InputOTPSlot index={4} />
                      <InputOTPSlot index={5} />
                    </InputOTPGroup>
                  </InputOTP>

                  {isLoading && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="text-sm">{t("auth.verifying")}</span>
                    </div>
                  )}

                  {error && <p className="text-sm text-destructive">{error}</p>}

                  <Button
                    type="button"
                    variant="ghost"
                    className="text-sm"
                    onClick={handleSendOTP}
                    disabled={isLoading}
                  >
                    {t("auth.resendOTP")}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Register link */}
        <p className="text-center text-sm text-muted-foreground mt-4">
          {t("auth.noAccount")}{" "}
          <Link
            href="/register"
            className="text-primary hover:underline font-medium"
          >
            {t("auth.createAccount")}
          </Link>
        </p>
      </div>
    </div>
  );
}
