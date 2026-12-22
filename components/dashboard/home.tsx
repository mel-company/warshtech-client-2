"use client";

import * as React from "react";
import {
  Users,
  Package,
  Wrench,
  UserCog,
  TrendingUp,
  AlertTriangle,
  ArrowUpLeft,
  ArrowDownLeft,
  Sparkles,
  CalendarDays,
  Receipt,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";

import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import apiClient from "@/lib/api";
import { extractListData } from "@/lib/list-response";
import type { Product } from "@/types";
import type { Invoice } from "@/types";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  type ChartConfig,
} from "@/components/ui/chart";

interface DashboardStats {
  totalCustomers: number;
  totalProducts: number;
  totalServices: number;
  totalEmployees: number;
  lowStockProducts: Array<{
    id: string;
    name: string;
    stock: number;
    minStock: number;
    unit: string;
  }>;
  recentCustomers: Array<{
    id: string;
    name: string;
    phone: string;
    cars: Array<{ id: string }>;
  }>;
}

interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ElementType;
  description?: string;
  trend?: { value: number; isPositive: boolean };
  className?: string;
  accent?: string;
}

function StatCard({
  title,
  value,
  icon: Icon,
  description,
  trend,
  className,
  accent = "from-primary/20 to-primary/5",
}: StatCardProps) {
  return (
    <Card
      className={cn(
        "card-hover relative overflow-hidden border-0 bg-gradient-to-br shadow-sm",
        accent,
        className,
      )}
    >
      <div className="pointer-events-none absolute -end-6 -top-6 size-24 rounded-full bg-primary/10 blur-2xl" />
      <CardHeader className="relative flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <div className="flex size-10 items-center justify-center rounded-xl bg-background/80 text-primary shadow-sm backdrop-blur-sm">
          <Icon className="size-5" />
        </div>
      </CardHeader>
      <CardContent className="relative">
        <div className="text-3xl font-bold tracking-tight animate-count-up">
          {value}
        </div>
        {(description || trend) && (
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {trend && trend.value > 0 && (
              <span
                className={cn(
                  "flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium",
                  trend.isPositive
                    ? "bg-success/15 text-success"
                    : "bg-destructive/15 text-destructive",
                )}
              >
                {trend.isPositive ? (
                  <ArrowUpLeft className="size-3" />
                ) : (
                  <ArrowDownLeft className="size-3" />
                )}
                {Math.abs(trend.value)}%
              </span>
            )}
            {description && <span>{description}</span>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ChartCard({
  title,
  description,
  icon: Icon,
  iconClassName,
  children,
  className,
}: {
  title: string;
  description: string;
  icon: React.ElementType;
  iconClassName?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("card-hover overflow-hidden", className)}>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <div
            className={cn(
              "flex size-8 items-center justify-center rounded-lg bg-primary/10",
              iconClassName,
            )}
          >
            <Icon className="size-4 text-primary" />
          </div>
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function toDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfMonthInput() {
  const now = new Date();
  return toDateInput(new Date(now.getFullYear(), now.getMonth(), 1));
}

function startOfWeekInput() {
  const now = new Date();
  const day = now.getDay();
  const diff = (day + 1) % 7; // Saturday start
  const start = new Date(now);
  start.setDate(now.getDate() - diff);
  return toDateInput(start);
}

function daysAgoInput(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return toDateInput(date);
}

type DatePreset = "today" | "week" | "month" | "days30" | "all" | "custom";

function detectDatePreset(from: string, to: string): DatePreset {
  if (!from && !to) return "all";
  const today = toDateInput(new Date());
  if (from === today && to === today) return "today";
  if (from === startOfWeekInput() && to === today) return "week";
  if (from === startOfMonthInput() && to === today) return "month";
  if (from === daysAgoInput(29) && to === today) return "days30";
  return "custom";
}

function invoiceDayKey(value: string | Date) {
  const date = new Date(value);
  return toDateInput(date);
}

function buildRevenueSeries(invoices: Invoice[], from: string, to: string) {
  const points: {
    month: string;
    revenue: number;
    invoices: number;
    sortKey: string;
  }[] = [];

  const end = to ? new Date(`${to}T00:00:00`) : new Date();
  const start = from
    ? new Date(`${from}T00:00:00`)
    : new Date(end.getFullYear(), end.getMonth() - 5, 1);
  const spanDays =
    Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  const daily = Boolean(from || to) && spanDays <= 45;

  if (daily) {
    const cursor = new Date(start);
    while (cursor <= end) {
      const sortKey = toDateInput(cursor);
      points.push({
        month: cursor.toLocaleDateString("ar", { day: "numeric", month: "short" }),
        revenue: 0,
        invoices: 0,
        sortKey,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
  } else {
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    const last = new Date(end.getFullYear(), end.getMonth(), 1);
    while (cursor <= last) {
      const sortKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
      points.push({
        month: cursor.toLocaleDateString("ar", { month: "short" }),
        revenue: 0,
        invoices: 0,
        sortKey,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
  }

  for (const inv of invoices) {
    if (inv.status === "CANCELLED") continue;
    const date = new Date(inv.createdAt);
    const sortKey = daily
      ? invoiceDayKey(date)
      : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const point = points.find((p) => p.sortKey === sortKey);
    if (point) {
      point.revenue += Number(inv.finalPrice) || 0;
      point.invoices += 1;
    }
  }

  return points;
}

function buildInventorySeries(products: Product[]) {
  let inStock = 0;
  let low = 0;
  let out = 0;

  for (const p of products) {
    const stock = Number(p.stock);
    const min = Number(p.minStock);
    if (stock <= 0) out += 1;
    else if (stock <= min) low += 1;
    else inStock += 1;
  }

  return { inStock, low, out };
}

function computeInvoiceTrend(currentCount: number, previousCount: number) {
  if (previousCount === 0) return { value: 0, isPositive: true };
  const change = Math.round(((currentCount - previousCount) / previousCount) * 100);
  return { value: Math.abs(change), isPositive: change >= 0 };
}

function RecentCustomersCard({
  customers,
}: {
  customers: DashboardStats["recentCustomers"];
}) {
  const { t } = useTranslation();

  const getInitials = (name: string) =>
    name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2);

  return (
    <Card className="card-hover h-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="size-5 text-primary" />
          {t.dashboard.recentCustomers}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {customers.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t.dashboard.charts.noChartData}
          </p>
        ) : (
          <div className="space-y-4">
            {customers.map((customer) => (
              <div
                key={customer.id}
                className="flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <Avatar className="size-9 ring-2 ring-primary/10">
                    <AvatarFallback className="bg-primary/10 text-primary text-xs">
                      {getInitials(customer.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{customer.name}</span>
                    <span className="text-xs text-muted-foreground" dir="ltr">
                      {customer.phone}
                    </span>
                  </div>
                </div>
                <Badge variant="secondary" className="text-xs">
                  {customer.cars.length}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function DashboardHome() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [stats, setStats] = React.useState<DashboardStats | null>(null);
  const [products, setProducts] = React.useState<Product[]>([]);
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [services, setServices] = React.useState<
    Array<{ id: string; name: string; price: number; isActive: boolean }>
  >([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [fromDate, setFromDate] = React.useState(startOfMonthInput);
  const [toDate, setToDate] = React.useState(() => toDateInput(new Date()));
  const [customRange, setCustomRange] = React.useState(false);
  const [previousInvoiceCount, setPreviousInvoiceCount] = React.useState(0);
  const [invoiceTotal, setInvoiceTotal] = React.useState(0);

  const dateQuery = React.useMemo(() => {
    const params = new URLSearchParams();
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    const query = params.toString();
    return query ? `?${query}` : "";
  }, [fromDate, toDate]);

  React.useEffect(() => {
    void loadDashboard();
    // Reload when the selected date range changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromDate, toDate]);

  const loadDashboard = async () => {
    setIsLoading(true);
    try {
      const invoiceQuery = dateQuery
        ? `/invoices?take=1000&${dateQuery.slice(1)}`
        : "/invoices?take=1000";
      const [dashboardRes, productsRes, invoicesRes, servicesRes] =
        await Promise.all([
          apiClient.get<DashboardStats>(`/dashboard${dateQuery}`),
          apiClient
            .get<{ data: Product[] }>("/products?take=500")
            .catch(() => ({ data: [] as Product[] })),
          apiClient
            .get<{ data: Invoice[]; total?: number }>(invoiceQuery)
            .catch(() => ({ data: [] as Invoice[], total: 0 })),
          apiClient
            .get<{
              data: Array<{
                id: string;
                name: string;
                price: number;
                isActive: boolean;
              }>;
            }>("/services?take=500")
            .catch(() => ({ data: [] })),
        ]);

      setStats(dashboardRes);
      setProducts(extractListData(productsRes));
      const invoiceRows = extractListData(invoicesRes);
      setInvoices(invoiceRows);
      setInvoiceTotal(invoicesRes.total ?? invoiceRows.length);
      setServices(
        extractListData(servicesRes)
          .filter((s) => s.isActive !== false)
          .slice(0, 6),
      );

      if (fromDate && toDate) {
        const start = new Date(`${fromDate}T00:00:00`);
        const end = new Date(`${toDate}T00:00:00`);
        const span = Math.max(
          1,
          Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1,
        );
        const prevEnd = new Date(start);
        prevEnd.setDate(prevEnd.getDate() - 1);
        const prevStart = new Date(prevEnd);
        prevStart.setDate(prevStart.getDate() - (span - 1));
        const prevQuery = `/invoices?take=1&from=${toDateInput(prevStart)}&to=${toDateInput(prevEnd)}`;
        const prevRes = await apiClient
          .get<{ total?: number; data: Invoice[] }>(prevQuery)
          .catch(() => ({ total: 0, data: [] as Invoice[] }));
        setPreviousInvoiceCount(prevRes.total ?? extractListData(prevRes).length);
      } else {
        setPreviousInvoiceCount(0);
      }
    } catch (error) {
      console.error("Failed to fetch dashboard:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const datePreset = customRange
    ? "custom"
    : detectDatePreset(fromDate, toDate);

  const applyPreset = (preset: DatePreset) => {
    const today = toDateInput(new Date());
    if (preset === "custom") {
      setCustomRange(true);
      if (!fromDate) setFromDate(startOfMonthInput());
      if (!toDate) setToDate(today);
      return;
    }
    setCustomRange(false);
    if (preset === "all") {
      setFromDate("");
      setToDate("");
      return;
    }
    setToDate(today);
    if (preset === "today") setFromDate(today);
    if (preset === "week") setFromDate(startOfWeekInput());
    if (preset === "month") setFromDate(startOfMonthInput());
    if (preset === "days30") setFromDate(daysAgoInput(29));
  };

  const revenueData = React.useMemo(
    () => buildRevenueSeries(invoices, fromDate, toDate),
    [invoices, fromDate, toDate],
  );

  const periodRevenue = React.useMemo(
    () =>
      invoices
        .filter((inv) => inv.status !== "CANCELLED")
        .reduce((sum, inv) => sum + (Number(inv.finalPrice) || 0), 0),
    [invoices],
  );

  const inventory = React.useMemo(
    () => buildInventorySeries(products),
    [products],
  );

  const overviewData = React.useMemo(
    () => [
      {
        name: t.dashboard.totalCustomers,
        value: stats?.totalCustomers ?? 0,
        fill: "var(--color-customers)",
      },
      {
        name: t.dashboard.totalProducts,
        value: stats?.totalProducts ?? 0,
        fill: "var(--color-products)",
      },
      {
        name: t.dashboard.totalServices,
        value: stats?.totalServices ?? 0,
        fill: "var(--color-services)",
      },
      {
        name: t.dashboard.totalEmployees,
        value: stats?.totalEmployees ?? 0,
        fill: "var(--color-employees)",
      },
    ],
    [stats, t],
  );

  const inventoryData = React.useMemo(
    () => [
      {
        status: t.dashboard.charts.inStock,
        count: inventory.inStock,
        fill: "var(--color-inStock)",
      },
      {
        status: t.dashboard.charts.lowStockStatus,
        count: inventory.low,
        fill: "var(--color-lowStock)",
      },
      {
        status: t.dashboard.charts.outOfStock,
        count: inventory.out,
        fill: "var(--color-outOfStock)",
      },
    ],
    [inventory, t],
  );

  const lowStockChartData = React.useMemo(
    () =>
      (stats?.lowStockProducts ?? []).slice(0, 6).map((p) => ({
        name: p.name.length > 14 ? `${p.name.slice(0, 14)}…` : p.name,
        stock: Number(p.stock),
        minStock: Number(p.minStock),
      })),
    [stats?.lowStockProducts],
  );

  const servicesChartData = React.useMemo(
    () =>
      services.map((s) => ({
        name: s.name.length > 12 ? `${s.name.slice(0, 12)}…` : s.name,
        price: Number(s.price),
      })),
    [services],
  );

  const invoiceTrend = React.useMemo(
    () => computeInvoiceTrend(invoiceTotal, previousInvoiceCount),
    [invoiceTotal, previousInvoiceCount],
  );

  const overviewConfig = {
    customers: { label: t.dashboard.totalCustomers, color: "var(--chart-1)" },
    products: { label: t.dashboard.totalProducts, color: "var(--chart-2)" },
    services: { label: t.dashboard.totalServices, color: "var(--chart-3)" },
    employees: { label: t.dashboard.totalEmployees, color: "var(--chart-4)" },
  } satisfies ChartConfig;

  const revenueConfig = {
    revenue: {
      label: t.dashboard.charts.revenueLabel,
      color: "var(--chart-1)",
    },
    invoices: {
      label: t.dashboard.charts.invoicesLabel,
      color: "var(--chart-4)",
    },
  } satisfies ChartConfig;

  const inventoryConfig = {
    inStock: { label: t.dashboard.charts.inStock, color: "var(--chart-2)" },
    lowStock: {
      label: t.dashboard.charts.lowStockStatus,
      color: "var(--chart-3)",
    },
    outOfStock: {
      label: t.dashboard.charts.outOfStock,
      color: "var(--chart-4)",
    },
  } satisfies ChartConfig;

  const stockBarConfig = {
    stock: {
      label: t.dashboard.charts.currentStock,
      color: "var(--chart-1)",
    },
    minStock: {
      label: t.dashboard.charts.minStock,
      color: "var(--chart-3)",
    },
  } satisfies ChartConfig;

  const servicesConfig = {
    price: { label: t.dashboard.totalServices, color: "var(--chart-1)" },
  } satisfies ChartConfig;

  if (isLoading && !stats) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3">
        <div className="size-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">{t.common.loading}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/15 via-card to-card p-6 shadow-sm">
        <div className="pointer-events-none absolute -start-10 -top-10 size-40 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-10 -end-10 size-32 rounded-full bg-chart-2/20 blur-3xl" />
        <div className="relative">
          <div className="mb-1 flex items-center gap-2 text-primary">
            <Sparkles className="size-4" />
            <span className="text-xs font-medium uppercase tracking-wide">
              {t.dashboard.title}
            </span>
          </div>
          <h2 className="text-2xl font-bold md:text-3xl">
            {t.dashboard.welcome}، {user?.name || "المستخدم"}
          </h2>
          <p className="mt-1 text-muted-foreground">
            {t.dashboard.summaryToday}
          </p>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border bg-card p-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-medium">
          <CalendarDays className="size-4 text-primary" />
          {t.dashboard.dateFilter}
          {isLoading ? (
            <span className="text-xs font-normal text-muted-foreground">
              {t.common.loading}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label>{t.reports.period}</Label>
            <Select
              value={datePreset}
              onValueChange={(value) => applyPreset(value as DatePreset)}
            >
              <SelectTrigger className="w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">{t.dashboard.presets.today}</SelectItem>
                <SelectItem value="week">{t.dashboard.presets.week}</SelectItem>
                <SelectItem value="month">{t.dashboard.presets.month}</SelectItem>
                <SelectItem value="days30">{t.dashboard.presets.days30}</SelectItem>
                <SelectItem value="all">{t.dashboard.presets.all}</SelectItem>
                <SelectItem value="custom">{t.dashboard.presets.custom}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {datePreset === "custom" ? (
            <>
              <div className="space-y-1">
                <Label htmlFor="dashboard-from">{t.dashboard.fromDate}</Label>
                <Input
                  id="dashboard-from"
                  type="date"
                  dir="ltr"
                  className="w-[160px]"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="dashboard-to">{t.dashboard.toDate}</Label>
                <Input
                  id="dashboard-to"
                  type="date"
                  dir="ltr"
                  className="w-[160px]"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>
            </>
          ) : fromDate && toDate ? (
            <p className="pb-2 text-sm text-muted-foreground" dir="ltr">
              {fromDate} — {toDate}
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title={t.dashboard.periodRevenue}
          value={`${periodRevenue.toLocaleString("en-US")} ${t.currency.symbol}`}
          icon={Wallet}
          accent="from-emerald-500/10 to-card"
        />
        <StatCard
          title={t.dashboard.periodInvoices}
          value={invoiceTotal}
          icon={Receipt}
          trend={invoiceTrend}
          description={
            invoiceTrend.value > 0 ? t.dashboard.charts.invoicesLabel : undefined
          }
          accent="from-sky-500/10 to-card"
        />
        <StatCard
          title={
            fromDate || toDate
              ? t.dashboard.newCustomers
              : t.dashboard.totalCustomers
          }
          value={stats?.totalCustomers ?? 0}
          icon={Users}
          accent="from-blue-500/10 to-card"
        />
        <StatCard
          title={t.dashboard.totalProducts}
          value={stats?.totalProducts ?? 0}
          icon={Package}
          accent="from-violet-500/10 to-card"
        />
        <StatCard
          title={t.dashboard.totalServices}
          value={stats?.totalServices ?? 0}
          icon={Wrench}
          accent="from-emerald-500/10 to-card"
        />
        <StatCard
          title={t.dashboard.totalEmployees}
          value={stats?.totalEmployees ?? 0}
          icon={UserCog}
          accent="from-amber-500/10 to-card"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title={t.dashboard.charts.overview}
          description={t.dashboard.charts.overviewDesc}
          icon={TrendingUp}
        >
          <ChartContainer config={overviewConfig} className="h-[280px] w-full">
            <BarChart data={overviewData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                {overviewData.map((entry, i) => (
                  <linearGradient
                    key={entry.name}
                    id={`barGrad${i}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor={entry.fill} stopOpacity={0.9} />
                    <stop offset="100%" stopColor={entry.fill} stopOpacity={0.35} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="4 4" className="stroke-border/50" />
              <XAxis
                dataKey="name"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                interval={0}
                tick={{ fontSize: 11 }}
              />
              <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={32} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={56}>
                {overviewData.map((entry, i) => (
                  <Cell key={entry.name} fill={`url(#barGrad${i})`} />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>
        </ChartCard>

        <ChartCard
          title={t.dashboard.charts.revenue}
          description={t.dashboard.charts.revenueDesc}
          icon={TrendingUp}
          iconClassName="bg-success/10"
        >
          {revenueData.every((d) => d.revenue === 0 && d.invoices === 0) ? (
            <p className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">
              {t.dashboard.charts.noChartData}
            </p>
          ) : (
            <ChartContainer config={revenueConfig} className="h-[280px] w-full">
              <AreaChart data={revenueData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-revenue)" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="var(--color-revenue)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="4 4" className="stroke-border/50" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis tickLine={false} axisLine={false} width={40} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="var(--color-revenue)"
                  strokeWidth={2.5}
                  fill="url(#revenueFill)"
                  dot={{ fill: "var(--color-revenue)", r: 3, strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ChartContainer>
          )}
        </ChartCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <ChartCard
          title={t.dashboard.charts.inventory}
          description={t.dashboard.charts.inventoryDesc}
          icon={Package}
          className="lg:col-span-1"
        >
          {products.length === 0 ? (
            <p className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
              {t.dashboard.charts.noChartData}
            </p>
          ) : (
            <ChartContainer config={inventoryConfig} className="mx-auto h-[240px] w-full max-w-[280px]">
              <PieChart>
                <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                <Pie
                  data={inventoryData}
                  dataKey="count"
                  nameKey="status"
                  innerRadius={58}
                  outerRadius={88}
                  paddingAngle={3}
                  strokeWidth={2}
                >
                  {inventoryData.map((entry) => (
                    <Cell key={entry.status} fill={entry.fill} />
                  ))}
                </Pie>
                <ChartLegend content={<ChartLegendContent nameKey="status" />} />
              </PieChart>
            </ChartContainer>
          )}
        </ChartCard>

        <ChartCard
          title={t.dashboard.charts.lowStock}
          description={t.dashboard.charts.lowStockDesc}
          icon={AlertTriangle}
          iconClassName="bg-warning/10"
          className="lg:col-span-2"
        >
          {lowStockChartData.length === 0 ? (
            <p className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
              {t.dashboard.charts.noLowStock}
            </p>
          ) : (
            <ChartContainer config={stockBarConfig} className="h-[240px] w-full">
              <BarChart
                data={lowStockChartData}
                layout="vertical"
                margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
              >
                <CartesianGrid horizontal={false} strokeDasharray="4 4" className="stroke-border/50" />
                <XAxis type="number" tickLine={false} axisLine={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  width={72}
                  tick={{ fontSize: 11 }}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="stock" fill="var(--color-stock)" radius={[0, 6, 6, 0]} barSize={14} />
                <Bar dataKey="minStock" fill="var(--color-minStock)" radius={[0, 6, 6, 0]} barSize={14} />
                <ChartLegend content={<ChartLegendContent />} />
              </BarChart>
            </ChartContainer>
          )}
        </ChartCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <ChartCard
          title={t.dashboard.charts.servicesPrices}
          description={t.dashboard.charts.servicesPricesDesc}
          icon={Wrench}
          className="lg:col-span-2"
        >
          {servicesChartData.length === 0 ? (
            <p className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">
              {t.dashboard.charts.noChartData}
            </p>
          ) : (
            <ChartContainer config={servicesConfig} className="h-[220px] w-full">
              <BarChart data={servicesChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="serviceBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-price)" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="var(--color-price)" stopOpacity={0.4} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="4 4" className="stroke-border/50" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} tick={{ fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} width={44} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="price" fill="url(#serviceBar)" radius={[8, 8, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ChartContainer>
          )}
        </ChartCard>

        <RecentCustomersCard customers={stats?.recentCustomers ?? []} />
      </div>
    </div>
  );
}
