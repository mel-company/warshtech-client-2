"use client";

import * as React from "react";
import { Banknote, CreditCard, Landmark, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";

import { useTranslation } from "@/lib/i18n";
import apiClient from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type CashCloseSummary = {
  date: string;
  collected: { cash: number; card: number; transfer: number; total: number };
  expectedCash: number;
  companyCreditToday: number;
  unpaidOpen: number;
  completedToday: number;
  paymentsCount: number;
  payments: Array<{
    id: string;
    amount: number;
    method: "CASH" | "CARD" | "TRANSFER" | "CREDIT";
    createdAt: string;
    invoiceNumber: string;
    buyer: string;
    plate: string | null;
    source: "pos" | "workshop";
  }>;
  companyInvoices: Array<{
    id: string;
    invoiceNumber: string;
    company: string;
    finalPrice: number;
    due: number;
  }>;
  close: {
    id: string;
    countedCash: number;
    expectedCash: number;
    cashDiff: number;
    notes: string | null;
    createdAt: string;
  } | null;
};

function todayInput() {
  const d = new Date();
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function money(value: number, symbol: string) {
  return `${value.toLocaleString("en-US")} ${symbol}`;
}

export function CashClosePage() {
  const { t } = useTranslation();
  const [date, setDate] = React.useState(todayInput);
  const [summary, setSummary] = React.useState<CashCloseSummary | null>(null);
  const [countedCash, setCountedCash] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [closing, setClosing] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiClient.get<CashCloseSummary>(
        `/cash-close?date=${encodeURIComponent(date)}`,
      );
      setSummary(data);
      if (data.close) {
        setCountedCash(String(data.close.countedCash));
        setNotes(data.close.notes ?? "");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.fetchFailed,
      );
    } finally {
      setLoading(false);
    }
  }, [date, t.messages.error.fetchFailed]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleClose = async () => {
    const counted = Number(countedCash);
    if (!Number.isFinite(counted) || counted < 0) {
      toast.error(t.cashClose.countedRequired);
      return;
    }
    setClosing(true);
    try {
      const data = await apiClient.post<CashCloseSummary>("/cash-close", {
        date,
        countedCash: counted,
        notes: notes.trim() || undefined,
      });
      setSummary(data);
      toast.success(t.cashClose.closed);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    } finally {
      setClosing(false);
    }
  };

  const diff =
    summary && countedCash !== ""
      ? Number(countedCash) - summary.expectedCash
      : summary?.close?.cashDiff ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold">{t.cashClose.title}</h2>
          <p className="text-muted-foreground">{t.cashClose.subtitle}</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="close-date">{t.cashClose.date}</Label>
          <Input
            id="close-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-[180px]"
          />
        </div>
      </div>

      {loading || !summary ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          {summary.close ? (
            <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
              {t.cashClose.alreadyClosed}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Banknote className="size-4" />
                  {t.cashClose.cash}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold tabular-nums">
                {money(summary.collected.cash, t.currency.symbol)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <CreditCard className="size-4" />
                  {t.cashClose.card}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold tabular-nums">
                {money(summary.collected.card, t.currency.symbol)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Landmark className="size-4" />
                  {t.cashClose.transfer}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold tabular-nums">
                {money(summary.collected.transfer, t.currency.symbol)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">{t.cashClose.totalIn}</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold tabular-nums">
                {money(summary.collected.total, t.currency.symbol)}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <Card>
              <CardContent className="pt-4">
                <p className="text-sm text-muted-foreground">
                  {t.cashClose.companyCredit}
                </p>
                <p className="text-xl font-bold tabular-nums">
                  {money(summary.companyCreditToday, t.currency.symbol)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-sm text-muted-foreground">
                  {t.cashClose.unpaidOpen}
                </p>
                <p className="text-xl font-bold tabular-nums">
                  {money(summary.unpaidOpen, t.currency.symbol)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-sm text-muted-foreground">
                  {t.cashClose.completedToday}
                </p>
                <p className="text-xl font-bold tabular-nums">
                  {summary.completedToday}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Lock className="size-4" />
                {t.cashClose.drawer}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm">
                {t.cashClose.expectedCash}:{" "}
                <span className="font-bold tabular-nums">
                  {money(summary.expectedCash, t.currency.symbol)}
                </span>
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>{t.cashClose.countedCash}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={countedCash}
                    disabled={!!summary.close}
                    onChange={(e) => setCountedCash(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>{t.cashClose.notes}</Label>
                  <Input
                    value={notes}
                    disabled={!!summary.close}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>
              {countedCash !== "" ? (
                <p
                  className={
                    Math.abs(diff) < 0.01
                      ? "text-sm text-green-600"
                      : "text-sm text-amber-600"
                  }
                >
                  {t.cashClose.diff}: {money(diff, t.currency.symbol)}
                </p>
              ) : null}
              {!summary.close ? (
                <Button onClick={() => void handleClose()} disabled={closing}>
                  {closing ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    t.cashClose.closeDay
                  )}
                </Button>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t.cashClose.payments} ({summary.paymentsCount})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {summary.payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t.cashClose.noPayments}
                </p>
              ) : (
                summary.payments.map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium" dir="ltr">
                        {row.invoiceNumber}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {row.buyer}
                        {row.plate ? ` · ${row.plate}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">
                        {row.source === "pos"
                          ? t.cashClose.fromPos
                          : t.cashClose.fromWorkshop}
                      </Badge>
                      <Badge variant="secondary">
                        {t.invoices.methods[row.method]}
                      </Badge>
                      <span className="font-bold tabular-nums">
                        {money(row.amount, t.currency.symbol)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
