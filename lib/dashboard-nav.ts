import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  UserRound,
  ShoppingCart,
  ClipboardList,
  FileText,
  Users,
  Building2,
  Package,
  Warehouse,
  Truck,
  Wrench,
  UserCog,
  Shield,
  Settings,
  GitBranch,
  BarChart3,
  CalendarClock,
  Wallet,
  BookOpen,
  RotateCcw,
} from "lucide-react";
import type { AuthUser } from "@/types";
import { canManageCompanies } from "@/lib/companies-access";
import {
  canAccessReception,
  canAccessPos,
  canAccessActiveService,
  canAccessAdminDashboard,
  canAccessWorkspaceHome,
  canAccessReports,
  canAccessCashClose,
  canAccessAccounting,
} from "@/lib/user-capabilities";
import { hasPosNavAccess, hasPosSellAccess } from "@/lib/pos-permissions";
import {
  hasReceptionistPermissions,
  hasReceptionistReadAccess,
} from "@/lib/reception-permissions";

export type NavGroupId =
  | "overview"
  | "workshop"
  | "inventory"
  | "catalog"
  | "reports"
  | "accounting"
  | "administration";

export type NavLabelKey = keyof typeof import("@/lib/i18n/ar").ar.nav;

export interface NavContext {
  user: AuthUser | null;
  hasPermission: (resource: string, level: "read" | "write") => boolean;
}

export interface DashboardNavItem {
  id: string;
  href: string;
  icon: LucideIcon;
  labelKey: NavLabelKey;
  group: NavGroupId;
  isVisible: (ctx: NavContext) => boolean;
}

export const NAV_GROUP_ORDER: NavGroupId[] = [
  "overview",
  "workshop",
  "inventory",
  "catalog",
  "reports",
  "accounting",
  "administration",
];

export const DASHBOARD_NAV_ITEMS: DashboardNavItem[] = [
  {
    id: "dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    labelKey: "dashboard",
    group: "overview",
    isVisible: ({ user }) => {
      if (!user) return false;
      if (user.role === "Owner") return true;
      return (
        canAccessAdminDashboard(user) || canAccessWorkspaceHome(user)
      );
    },
  },
  {
    id: "pos",
    href: "/dashboard/pos",
    icon: ShoppingCart,
    labelKey: "pos",
    group: "workshop",
    isVisible: ({ user }) => canAccessPos(user),
  },
  {
    id: "reception",
    href: "/dashboard/reception",
    icon: UserRound,
    labelKey: "reception",
    group: "workshop",
    isVisible: ({ user }) => canAccessReception(user),
  },
  {
    id: "active-service",
    href: "/dashboard/active-service",
    icon: ClipboardList,
    labelKey: "activeService",
    group: "workshop",
    isVisible: ({ user }) => canAccessActiveService(user),
  },
  {
    id: "maintenance",
    href: "/dashboard/maintenance",
    icon: CalendarClock,
    labelKey: "maintenance",
    group: "workshop",
    isVisible: ({ hasPermission }) => hasPermission("customers", "read"),
  },
  {
    id: "invoices",
    href: "/dashboard/invoices",
    icon: FileText,
    labelKey: "invoices",
    group: "workshop",
    isVisible: ({ hasPermission }) => hasPermission("invoices", "read"),
  },
  {
    id: "returns",
    href: "/dashboard/returns",
    icon: RotateCcw,
    labelKey: "returns",
    group: "workshop",
    isVisible: ({ hasPermission }) =>
      hasPermission("invoices", "read") || hasPermission("products", "read"),
  },
  {
    id: "cash-close",
    href: "/dashboard/cash-close",
    icon: Wallet,
    labelKey: "cashClose",
    group: "workshop",
    isVisible: ({ user }) => canAccessCashClose(user),
  },
  {
    id: "customers",
    href: "/dashboard/customers",
    icon: Users,
    labelKey: "customers",
    group: "catalog",
    isVisible: ({ hasPermission }) => hasPermission("customers", "read"),
  },
  {
    id: "companies",
    href: "/dashboard/companies",
    icon: Building2,
    labelKey: "companies",
    group: "catalog",
    isVisible: ({ user }) => canManageCompanies(user),
  },
  {
    id: "products",
    href: "/dashboard/products",
    icon: Package,
    labelKey: "products",
    group: "inventory",
    isVisible: ({ hasPermission }) => hasPermission("products", "read"),
  },
  {
    id: "warehouse",
    href: "/dashboard/warehouse",
    icon: Warehouse,
    labelKey: "warehouse",
    group: "inventory",
    isVisible: ({ hasPermission }) => hasPermission("products", "read"),
  },
  {
    id: "purchasing",
    href: "/dashboard/purchasing",
    icon: Truck,
    labelKey: "purchasing",
    group: "inventory",
    isVisible: ({ hasPermission }) => hasPermission("products", "read"),
  },
  {
    id: "services",
    href: "/dashboard/services",
    icon: Wrench,
    labelKey: "services",
    group: "catalog",
    isVisible: ({ hasPermission }) => hasPermission("services", "read"),
  },
  {
    id: "accounting",
    href: "/dashboard/accounting",
    icon: BookOpen,
    labelKey: "accounting",
    group: "accounting",
    isVisible: ({ user }) => canAccessAccounting(user),
  },
  {
    id: "reports",
    href: "/dashboard/reports",
    icon: BarChart3,
    labelKey: "detailedReports",
    group: "reports",
    isVisible: ({ user }) => canAccessReports(user),
  },
  {
    id: "employees",
    href: "/dashboard/employees",
    icon: UserCog,
    labelKey: "employees",
    group: "administration",
    isVisible: ({ hasPermission }) => hasPermission("employees", "read"),
  },
  {
    id: "users",
    href: "/dashboard/users",
    icon: Users,
    labelKey: "users",
    group: "administration",
    isVisible: ({ hasPermission }) => hasPermission("users", "read"),
  },
  {
    id: "roles",
    href: "/dashboard/roles",
    icon: Shield,
    labelKey: "roles",
    group: "administration",
    isVisible: ({ hasPermission }) => hasPermission("roles", "read"),
  },
  {
    id: "branches",
    href: "/dashboard/branches",
    icon: GitBranch,
    labelKey: "branches",
    group: "administration",
    isVisible: ({ user, hasPermission }) => {
      if (!user) return false;
      if (user.role === "Owner") return true;
      return hasPermission("settings", "read");
    },
  },
  {
    id: "settings",
    href: "/dashboard/settings",
    icon: Settings,
    labelKey: "settings",
    group: "administration",
    isVisible: ({ user, hasPermission }) => {
      if (!user) return false;
      if (user.role === "Owner") return true;
      return hasPermission("settings", "read");
    },
  },
];

export interface NavGroup {
  id: NavGroupId;
  items: DashboardNavItem[];
}

/** سياق تنقل من المستخدم فقط (لتسجيل الدخول قبل تحميل AuthProvider الكامل) */
export function buildNavContextFromUser(user: AuthUser | null): NavContext {
  return {
    user,
    hasPermission(resource, level) {
      if (!user) return false;
      if (user.role === "Owner") return true;

      if (resource === "reception") {
        if (level === "write") {
          return hasReceptionistPermissions(user.permissions);
        }
        return canAccessReception(user);
      }

      if (resource === "pos") {
        if (level === "write") return hasPosSellAccess(user.permissions ?? []);
        return hasPosNavAccess(user.permissions ?? [], user.role);
      }

      const resourceUpper = resource.toUpperCase();
      const readPerm = `${resourceUpper}_READ`;
      const writePerm = `${resourceUpper}_WRITE`;

      if (level === "read") {
        return (
          user.permissions.includes(readPerm) ||
          user.permissions.includes(writePerm)
        );
      }
      return user.permissions.includes(writePerm);
    },
  };
}

export function getVisibleNavGroups(ctx: NavContext): NavGroup[] {
  const byGroup = new Map<NavGroupId, DashboardNavItem[]>();

  for (const item of DASHBOARD_NAV_ITEMS) {
    if (!item.isVisible(ctx)) continue;
    const list = byGroup.get(item.group) ?? [];
    list.push(item);
    byGroup.set(item.group, list);
  }

  return NAV_GROUP_ORDER.filter((id) => byGroup.has(id)).map((id) => ({
    id,
    items: byGroup.get(id)!,
  }));
}

export function getVisibleNavItems(ctx: NavContext): DashboardNavItem[] {
  return getVisibleNavGroups(ctx).flatMap((g) => g.items);
}

export function findNavItemByPath(pathname: string): DashboardNavItem | undefined {
  const sorted = [...DASHBOARD_NAV_ITEMS].sort(
    (a, b) => b.href.length - a.href.length,
  );
  return sorted.find(
    (item) =>
      pathname === item.href ||
      (item.href !== "/dashboard" && pathname.startsWith(item.href)),
  );
}

export function canAccessPath(ctx: NavContext, pathname: string): boolean {
  if (!ctx.user) return false;
  if (ctx.user.role === "Owner") return true;
  if (pathname === "/dashboard" || pathname === "/dashboard/") {
    return (
      canAccessAdminDashboard(ctx.user) ||
      canAccessWorkspaceHome(ctx.user)
    );
  }
  const item = findNavItemByPath(pathname);
  if (!item) return true;
  return item.isVisible(ctx);
}

export function getDefaultNavPath(ctx: NavContext): string {
  const user = ctx.user;
  if (!user) return "/user-login";

  // المالك فقط يدخل مباشرة على لوحة إدارة الإحصائيات
  if (user.role === "Owner") return "/dashboard";

  // موظفو العمل اليومي → صفحتهم مباشرة (POS / استقبال)
  if (canAccessPos(user)) return "/dashboard/pos";
  if (canAccessReception(user)) return "/dashboard/reception";

  const items = getVisibleNavItems(ctx).filter((i) => i.id !== "dashboard");
  const workItems = items.filter(
    (i) =>
      i.group === "workshop" ||
      i.group === "inventory" ||
      i.group === "catalog",
  );
  if (workItems[0]) return workItems[0].href;

  // صفحة اختصارات العمل (ليست إدارة المستخدمين)
  if (canAccessWorkspaceHome(user)) return "/dashboard";

  // مدراء النظام (مستخدمين/أدوار) بدون واجهة تشغيل
  if (canAccessAdminDashboard(user)) return "/dashboard";

  return items[0]?.href ?? "/dashboard";
}
