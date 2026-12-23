"use client";

import * as React from "react";
import { toast } from "sonner";
import apiClient from "@/lib/api";
import { extractListData } from "@/lib/list-response";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import type { Invoice, PaymentMethod } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

type SalesPreview = {
  invoiceId: string;
  invoiceNumber: string;
  remainingNet: number;
  remainingAr: number;
  products: Array<{
    invoiceProductId: string;
    name: string;
    remainingQty: number;
    soldQty: number;
    returnedQty: number;
  }>;
  services: Array<{
    invoiceServiceId: string;
    name: string;
    returned: boolean;
    net: number;
  }>;
};

type PurchaseOrder = {
  id: string;
  poNumber: string;
  supplierName: string;
  items?: Array<{ id: string; productName: string; receivedQty: number }>;
};

type PurchasePreview = {
  purchaseOrderId: string;
  poNumber: string;
  items: Array<{
    purchaseOrderItemId: string;
    name: string;
    remainingQty: number;
    receivedQty: number;
    returnedQty: number;
    stock: number;
  }>;
};

export function ReturnsPage() {
  const { t } = useTranslation();
  const { hasPermission } = useAuth();
  const canInvoiceWrite = hasPermission("invoices", "write");
  const canProductWrite = hasPermission("products", "write");
  const [tab, setTab] = React.useState<"sales" | "purchases">("sales");
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [orders, setOrders] = React.useState<PurchaseOrder[]>([]);
  const [salesReturns, setSalesReturns] = React.useState<any[]>([]);
  const [purchaseReturns, setPurchaseReturns] = React.useState<any[]>([]);
  const [invoiceId, setInvoiceId] = React.useState("");
  const [poId, setPoId] = React.useState("");
  const [salesPreview, setSalesPreview] = React.useState<SalesPreview | null>(null);
  const [purchasePreview, setPurchasePreview] = React.useState<PurchasePreview | null>(null);
  const [qty, setQty] = React.useState<Record<string, string>>({});
  const [refundMethod, setRefundMethod] = React.useState<PaymentMethod>("CASH");
  const [supplierRefund, setSupplierRefund] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    const [invoiceRes, poRes, salesRes, purchaseRes] = await Promise.all([
      apiClient.get("/invoices?take=100&status=COMPLETED"),
      apiClient.get("/warehouse/purchase-orders"),
      apiClient.get("/returns/sales"),
      apiClient.get("/returns/purchases"),
    ]);
    setInvoices(extractListData<Invoice>(invoiceRes));
    setOrders(extractListData<PurchaseOrder>(poRes));
    setSalesReturns(Array.isArray(salesRes) ? salesRes : extractListData(salesRes));
    setPurchaseReturns(
      Array.isArray(purchaseRes) ? purchaseRes : extractListData(purchaseRes),
    );
  }, []);

  React.useEffect(() => {
    load().catch(() => toast.error(t.messages.error.general));
  }, [load, t.messages.error.general]);

  React.useEffect(() => {
    if (!invoiceId) {
      setSalesPreview(null);
      return;
    }
    apiClient
      .get<SalesPreview>(`/returns/sales/preview/${invoiceId}`)
      .then(setSalesPreview)
      .catch((error) =>
        toast.error(error instanceof Error ? error.message : t.messages.error.general),
      );
  }, [invoiceId, t.messages.error.general]);

  React.useEffect(() => {
    if (!poId) {
      setPurchasePreview(null);
      return;
    }
    apiClient
      .get<PurchasePreview>(`/returns/purchases/preview/${poId}`)
      .then(setPurchasePreview)
      .catch((error) =>
        toast.error(error instanceof Error ? error.message : t.messages.error.general),
      );
  }, [poId, t.messages.error.general]);

  const submitSales = async () => {
    if (!salesPreview) return;
    const products = salesPreview.products
      .map((line) => ({
        invoiceProductId: line.invoiceProductId,
        quantity: Number(qty[line.invoiceProductId] || 0),
      }))
      .filter((line) => line.quantity > 0);
    const serviceIds = salesPreview.services
      .filter((line) => qty[line.invoiceServiceId] === "1")
      .map((line) => line.invoiceServiceId);
    setSaving(true);
    try {
      await apiClient.post("/returns/sales", {
        invoiceId: salesPreview.invoiceId,
        products,
        serviceIds,
        refundMethod,
      });
      toast.success(t.returns.saved);
      setQty({});
      await load();
      const preview = await apiClient.get<SalesPreview>(
        `/returns/sales/preview/${salesPreview.invoiceId}`,
      );
      setSalesPreview(preview);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.messages.error.general);
    } finally {
      setSaving(false);
    }
  };

  const submitPurchase = async () => {
    if (!purchasePreview) return;
    const lines = purchasePreview.items
      .map((line) => ({
        purchaseOrderItemId: line.purchaseOrderItemId,
        quantity: Number(qty[line.purchaseOrderItemId] || 0),
      }))
      .filter((line) => line.quantity > 0);
    setSaving(true);
    try {
      await apiClient.post("/returns/purchases", {
        purchaseOrderId: purchasePreview.purchaseOrderId,
        lines,
        supplierRefundAmount: Number(supplierRefund || 0) || undefined,
        supplierRefundMethod: Number(supplierRefund || 0) > 0 ? refundMethod : undefined,
      });
      toast.success(t.returns.saved);
      setQty({});
      setSupplierRefund("");
      await load();
      const preview = await apiClient.get<PurchasePreview>(
        `/returns/purchases/preview/${purchasePreview.purchaseOrderId}`,
      );
      setPurchasePreview(preview);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.messages.error.general);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 rtl-auto">
      <div>
        <h1 className="text-2xl font-bold">{t.returns.title}</h1>
        <p className="text-sm text-muted-foreground">{t.returns.subtitle}</p>
      </div>

      <div className="flex gap-2">
        <Button
          variant={tab === "sales" ? "default" : "outline"}
          onClick={() => setTab("sales")}
        >
          {t.returns.sales}
        </Button>
        <Button
          variant={tab === "purchases" ? "default" : "outline"}
          onClick={() => setTab("purchases")}
        >
          {t.returns.purchases}
        </Button>
      </div>

      {tab === "sales" ? (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <Label>{t.returns.invoice}</Label>
              <Select value={invoiceId} onValueChange={setInvoiceId}>
                <SelectTrigger>
                  <SelectValue placeholder={t.returns.pickInvoice} />
                </SelectTrigger>
                <SelectContent>
                  {invoices.map((invoice) => (
                    <SelectItem key={invoice.id} value={invoice.id}>
                      {invoice.invoiceNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t.returns.refundMethod}</Label>
              <Select
                value={refundMethod}
                onValueChange={(value) => setRefundMethod(value as PaymentMethod)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CASH">{t.returns.cash}</SelectItem>
                  <SelectItem value="CARD">{t.returns.card}</SelectItem>
                  <SelectItem value="TRANSFER">{t.returns.transfer}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {salesPreview && (
            <div className="space-y-3 rounded-lg border p-4">
              <p className="text-sm">
                {t.returns.remainingNet}: {salesPreview.remainingNet} · {t.returns.remainingAr}:{" "}
                {salesPreview.remainingAr}
              </p>
              {salesPreview.products.map((line) => (
                <div key={line.invoiceProductId} className="grid grid-cols-3 items-center gap-2">
                  <span>{line.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {t.returns.remainingQty}: {line.remainingQty}
                  </span>
                  <Input
                    type="number"
                    min={0}
                    max={line.remainingQty}
                    value={qty[line.invoiceProductId] ?? ""}
                    onChange={(e) =>
                      setQty((prev) => ({
                        ...prev,
                        [line.invoiceProductId]: e.target.value,
                      }))
                    }
                  />
                </div>
              ))}
              {salesPreview.services.map((line) => (
                <label key={line.invoiceServiceId} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    disabled={line.returned}
                    checked={qty[line.invoiceServiceId] === "1"}
                    onChange={(e) =>
                      setQty((prev) => ({
                        ...prev,
                        [line.invoiceServiceId]: e.target.checked ? "1" : "",
                      }))
                    }
                  />
                  {line.name} {line.returned ? `(${t.returns.alreadyReturned})` : ""}
                </label>
              ))}
              {canInvoiceWrite && (
                <Button onClick={submitSales} disabled={saving}>
                  {t.returns.submitSales}
                </Button>
              )}
            </div>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.returns.number}</TableHead>
                <TableHead>{t.returns.invoice}</TableHead>
                <TableHead>{t.returns.net}</TableHead>
                <TableHead>{t.returns.refund}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {salesReturns.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.returnNumber}</TableCell>
                  <TableCell>{row.invoiceNumber}</TableCell>
                  <TableCell>{row.netAmount}</TableCell>
                  <TableCell>{row.refundAmount}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <Label>{t.returns.purchaseOrder}</Label>
              <Select value={poId} onValueChange={setPoId}>
                <SelectTrigger>
                  <SelectValue placeholder={t.returns.pickOrder} />
                </SelectTrigger>
                <SelectContent>
                  {orders.map((order) => (
                    <SelectItem key={order.id} value={order.id}>
                      {order.poNumber} — {order.supplierName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t.returns.supplierRefund}</Label>
              <Input
                type="number"
                min={0}
                value={supplierRefund}
                onChange={(e) => setSupplierRefund(e.target.value)}
              />
            </div>
          </div>

          {purchasePreview && (
            <div className="space-y-3 rounded-lg border p-4">
              {purchasePreview.items.map((line) => (
                <div
                  key={line.purchaseOrderItemId}
                  className="grid grid-cols-3 items-center gap-2"
                >
                  <span>{line.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {t.returns.remainingQty}: {line.remainingQty}
                  </span>
                  <Input
                    type="number"
                    min={0}
                    max={line.remainingQty}
                    value={qty[line.purchaseOrderItemId] ?? ""}
                    onChange={(e) =>
                      setQty((prev) => ({
                        ...prev,
                        [line.purchaseOrderItemId]: e.target.value,
                      }))
                    }
                  />
                </div>
              ))}
              {canProductWrite && (
                <Button onClick={submitPurchase} disabled={saving}>
                  {t.returns.submitPurchase}
                </Button>
              )}
            </div>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.returns.number}</TableHead>
                <TableHead>{t.returns.purchaseOrder}</TableHead>
                <TableHead>{t.returns.net}</TableHead>
                <TableHead>{t.returns.refund}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {purchaseReturns.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.returnNumber}</TableCell>
                  <TableCell>{row.poNumber}</TableCell>
                  <TableCell>{row.amount}</TableCell>
                  <TableCell>{row.supplierRefundAmount}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
