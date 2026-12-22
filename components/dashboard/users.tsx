"use client";

import * as React from "react";
import { format } from "date-fns";
import { ar } from "date-fns/locale";
import {
  Plus,
  Search,
  MoreHorizontal,
  Pencil,
  Trash2,
  Shield,
  Phone,
  Clock,
  Eye,
  EyeOff,
  CheckCircle,
  XCircle,
  Users,
  Package,
  Wrench,
  UserCog,
  FileText,
  Lock,
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  Link2,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import type {
  User,
  UserPosition,
  UserFormData,
  Role,
  Permission,
} from "@/types";
import apiClient from "@/lib/api";
import { workshopUrl } from "@/lib/workshop-host";
import { useBranch } from "@/components/dashboard/branch-context";
import { ALL_BRANCHES } from "@/lib/branch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { ResponsiveModal, ConfirmDialog } from "@/components/responsive-modal";
import { PermissionGrid } from "@/components/dashboard/permission-grid";
import { findReceptionistRoleId } from "@/lib/reception-permissions";
import { findAccountantRoleId, findCashierRoleId } from "@/lib/pos-permissions";

// =============================================================================
// Legacy permission grid (unused)
// =============================================================================

interface PermissionGridProps {
  permissions: Role["permissions"];
  onChange: (permissions: Role["permissions"]) => void;
  readonly?: boolean;
}

type ResourceType =
  | "customers"
  | "products"
  | "services"
  | "employees"
  | "users"
  | "invoices"
  | "settings";

type PermissionLevel = "none" | "read" | "write";

const resourceIcons: Record<ResourceType, React.ElementType> = {
  customers: Users,
  products: Package,
  services: Wrench,
  employees: UserCog,
  users: Shield,
  invoices: FileText,
  settings: FileText,
};

const resourcePermissionMap: Record<
  ResourceType,
  { read: Permission; write: Permission }
> = {
  customers: { read: "CUSTOMERS_READ", write: "CUSTOMERS_WRITE" },
  products: { read: "PRODUCTS_READ", write: "PRODUCTS_WRITE" },
  services: { read: "SERVICES_READ", write: "SERVICES_WRITE" },
  employees: { read: "EMPLOYEES_READ", write: "EMPLOYEES_WRITE" },
  users: { read: "USERS_READ", write: "USERS_WRITE" },
  invoices: { read: "INVOICES_READ", write: "INVOICES_WRITE" },
  settings: { read: "SETTINGS_READ", write: "SETTINGS_WRITE" },
};

function _LegacyPermissionGridUnused({
  permissions,
  onChange,
  readonly = false,
}: PermissionGridProps) {
  const { t } = useTranslation();
  const resources: ResourceType[] = [
    "customers",
    "products",
    "services",
    "employees",
    "users",
    "invoices",
    "settings",
  ];
  const levels: PermissionLevel[] = ["none", "read", "write"];

  const getPermissionLevel = (resource: ResourceType): PermissionLevel => {
    const perms = resourcePermissionMap[resource];
    if (permissions.includes(perms.write)) return "write";
    if (permissions.includes(perms.read)) return "read";
    return "none";
  };

  const handleChange = (resource: ResourceType, level: PermissionLevel) => {
    if (readonly) return;
    const perms = resourcePermissionMap[resource];
    const newPermissions = permissions.filter(
      (p) => p !== perms.read && p !== perms.write,
    );
    if (level === "read") newPermissions.push(perms.read);
    if (level === "write") {
      newPermissions.push(perms.read);
      newPermissions.push(perms.write);
    }
    onChange(newPermissions);
  };

  return (
    <div className="space-y-3">
      {resources.map((resource) => {
        const Icon = resourceIcons[resource];
        const currentLevel = getPermissionLevel(resource);
        return (
          <div
            key={resource}
            className="flex items-center justify-between gap-4 p-3 rounded-lg border bg-card"
          >
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-md bg-muted">
                <Icon className="size-4" />
              </div>
              <span className="font-medium">
                {t.users.permissions[resource]}
              </span>
            </div>
            {readonly ? (
              <Badge
                variant={currentLevel === "none" ? "secondary" : "default"}
                className={cn(
                  currentLevel === "write" &&
                  "bg-success/10 text-success border-success/20",
                  currentLevel === "read" &&
                  "bg-chart-3/10 text-chart-3 border-chart-3/20",
                  currentLevel === "none" && "bg-muted text-muted-foreground",
                )}
              >
                {t.users.permissions[currentLevel]}
              </Badge>
            ) : (
              <Select
                value={currentLevel}
                onValueChange={(value: PermissionLevel) =>
                  handleChange(resource, value)
                }
              >
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {levels.map((level) => (
                    <SelectItem key={level} value={level}>
                      {t.users.permissions[level]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        );
      })}
    </div>
  );
}

// =============================================================================
// Helpers
// =============================================================================

function generateRandomPassword(length = 8): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function getUserLoginUrl(subdomain?: string): string {
  if (typeof window === "undefined") return "/user-login";
  const host = window.location.host;
  if (subdomain && !host.startsWith(`${subdomain}.`)) {
    const protocol = window.location.protocol;
    const targetHost = workshopUrl(subdomain);
    if (targetHost) {
      return `${protocol}//${targetHost}/user-login`;
    }
  }
  return `${window.location.origin}/user-login`;
}

// =============================================================================
// User Form Component
// =============================================================================

interface UserFormProps {
  user?: User;
  roles?: Role[];
  onSubmit: (data: UserFormData) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

function UserForm({
  user,
  roles: initialRoles = [],
  onSubmit,
  onCancel,
  isLoading,
}: UserFormProps) {
  const { t } = useTranslation();
  const { branches, choice } = useBranch();
  const [showPassword, setShowPassword] = React.useState(false);
  const [roles, setRoles] = React.useState<Role[]>(initialRoles);
  const [formData, setFormData] = React.useState<UserFormData>({
    name: user?.name || "",
    phone: user?.phone || "",
    password: "",
    position: user?.position || "viewer",
    roleId: user?.roleId || null,
    isActive: user?.isActive ?? true,
    branchId:
      user?.branchId ||
      (choice !== ALL_BRANCHES ? choice : "") ||
      branches.find((branch) => branch.isMain)?.id ||
      branches[0]?.id ||
      "",
  });

  React.useEffect(() => {
    if (initialRoles.length > 0) {
      setRoles(initialRoles);
      return;
    }
    const fetchRoles = async () => {
      try {
        const data = await apiClient.get<Role[]>("/roles");
        setRoles(data || []);
      } catch (error) {
        console.error("Failed to fetch roles:", error);
        setRoles([]);
      }
    };
    fetchRoles();
  }, [initialRoles]);

  const handleChange = (
    field: keyof UserFormData,
    value: string | boolean | UserPosition | null,
  ) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      // اقتراح الدور عند اختيار المنصب — الصلاحيات من الدور في DB فقط
      if (field === "position" && value === "receptionist") {
        const roleId = findReceptionistRoleId(roles);
        if (roleId) next.roleId = roleId;
      }
      if (field === "position" && value === "accountant") {
        const roleId = findAccountantRoleId(roles);
        if (roleId) next.roleId = roleId;
      }
      if (field === "position" && value === "cashier") {
        const roleId = findCashierRoleId(roles) ?? findAccountantRoleId(roles);
        if (roleId) next.roleId = roleId;
      }
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formData.name.trim();
    const trimmedPhone = formData.phone.trim();
    const trimmedPassword = formData.password?.trim() || "";

    if (!trimmedName) {
      toast.error(t.validation.required);
      return;
    }
    if (!trimmedPhone) {
      toast.error("رقم الهاتف مطلوب");
      return;
    }
    if (!user && !trimmedPassword) {
      toast.error("كلمة المرور مطلوبة للمستخدمين الجدد");
      return;
    }
    if (trimmedPassword && trimmedPassword.length < 6) {
      toast.error("كلمة المرور يجب أن تكون 6 أحرف على الأقل");
      return;
    }
    if (!formData.roleId) {
      toast.error("يجب اختيار دور للمستخدم حتى تظهر له صفحاته بعد الدخول");
      return;
    }

    const payload: UserFormData = {
      name: trimmedName,
      phone: trimmedPhone,
      position: formData.position,
      roleId: formData.roleId,
      isActive: formData.isActive,
      ...(trimmedPassword ? { password: trimmedPassword } : {}),
      ...(formData.branchId ? { branchId: formData.branchId } : {}),
    };
    onSubmit(payload);
  };

  const positions: UserPosition[] = [
    "admin",
    "manager",
    "cashier",
    "accountant",
    "receptionist",
    "viewer",
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-6 rtl-auto">
      {/* Basic Info */}
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="name">{t.users.name}</Label>
          <Input
            id="name"
            value={formData.name}
            onChange={(e) => handleChange("name", e.target.value)}
            placeholder="اسم المستخدم"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="phone">{t.users.phone}</Label>
          <PhoneInput
            id="phone"
            value={formData.phone}
            onValueChange={(value) => handleChange("phone", value)}
            placeholder="07803538208"
            required
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">{t.users.password}</Label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-xs text-primary"
              onClick={() => {
                handleChange("password", generateRandomPassword());
                setShowPassword(true);
              }}
            >
              <RefreshCw className="size-3" />
              توليد كلمة مرور
            </Button>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              value={formData.password}
              onChange={(e) => handleChange("password", e.target.value)}
              placeholder={
                user
                  ? "اتركه فارغاً للحفاظ على كلمة المرور الحالية"
                  : "كلمة المرور لتسجيل الدخول (6 أحرف على الأقل)"
              }
              minLength={user ? undefined : 6}
              className="pl-10 text-left"
              dir="ltr"
            />
            <p className="text-[11px] text-muted-foreground">
              كلمة المرور 6 أحرف أو أكثر — نفس شرط تسجيل الدخول
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute left-1 top-1/2 -translate-y-1/2 size-8"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            يسجّل المستخدم الدخول برقم الهاتف وكلمة المرور (بدون رمز تحقق)
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="position">{t.users.position}</Label>
          <Select
            value={formData.position}
            onValueChange={(value: UserPosition) =>
              handleChange("position", value)
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {positions.map((position) => (
                <SelectItem key={position} value={position}>
                  {t.users.positions[position]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="role">{t.users.roles}</Label>
          <Select
            value={formData.roleId || "none"}
            onValueChange={(value) =>
              handleChange("roleId", value === "none" ? null : value)
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="اختر الدور (اختياري)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">بدون دور</SelectItem>
              {roles.filter((role) => role.name !== 'Owner').map((role) => (
                <SelectItem key={role.id} value={role.id}>
                  {role.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!formData.roleId && (
            <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
              <AlertTriangle className="size-3.5 shrink-0" />
              <span>بدون دور لن يتمكن المستخدم من فتح الصفحات بعد الدخول</span>
            </p>
          )}
        </div>

        {branches.length > 1 && (
          <div className="space-y-2">
            <Label>{t.auth.branch}</Label>
            <Select
              value={formData.branchId || undefined}
              onValueChange={(value) => handleChange("branchId", value)}
            >
              <SelectTrigger>
                <SelectValue placeholder={t.auth.branchPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {branches.map((branch) => (
                  <SelectItem key={branch.id} value={branch.id}>
                    {branch.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <Separator />

      {/* Active Status */}
      <div className="flex items-center justify-between rounded-lg border p-4">
        <div className="space-y-0.5">
          <Label>{t.labels.status}</Label>
          <p className="text-sm text-muted-foreground">
            {formData.isActive
              ? "المستخدم يمكنه تسجيل الدخول"
              : "المستخدم معطل"}
          </p>
        </div>
        <Switch
          checked={formData.isActive}
          onCheckedChange={(checked) => handleChange("isActive", checked)}
        />
      </div>

      {/* Actions */}
      <div className="flex gap-2 pt-4">
        <Button type="submit" className="flex-1" disabled={isLoading}>
          {isLoading ? t.messages.loading : t.actions.save}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t.actions.cancel}
        </Button>
      </div>
    </form>
  );
}

// =============================================================================
// User Row Component
// =============================================================================

interface UserRowProps {
  user: User;
  onEdit: (user: User) => void;
  onResetPassword: (user: User) => void;
  onCopyLoginLink: (user: User) => void;
  onDelete: (user: User) => void;
  onToggleActive: (user: User) => void;
  onViewPermissions: (user: User) => void;
  canWrite: boolean;
}

function UserRow({
  user,
  onEdit,
  onResetPassword,
  onCopyLoginLink,
  onDelete,
  onToggleActive,
  onViewPermissions,
  canWrite,
}: UserRowProps) {
  const { t } = useTranslation();

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2);
  };

  const getPositionColor = (position: UserPosition) => {
    switch (position) {
      case "admin":
        return "bg-destructive/10 text-destructive border-destructive/20";
      case "manager":
        return "bg-chart-1/10 text-chart-1 border-chart-1/20";
      case "cashier":
        return "bg-chart-2/10 text-chart-2 border-chart-2/20";
      case "viewer":
        return "bg-muted text-muted-foreground";
      default:
        return "";
    }
  };

  return (
    <TableRow className={cn("table-row-hover", !user.isActive && "opacity-60")}>
      <TableCell>
        <div className="flex items-center gap-3">
          <Avatar className="size-10">
            <AvatarFallback className="bg-primary/10 text-primary text-sm">
              {getInitials(user.name)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="font-medium">{user.name}</span>
            <span className="text-xs text-muted-foreground" dir="ltr">
              {user.phone}
            </span>
            {user.branch?.name ? (
              <span className="text-xs text-muted-foreground">
                {user.branch.name}
              </span>
            ) : null}
          </div>
        </div>
      </TableCell>
      <TableCell>
        <Badge
          variant="outline"
          className={cn(getPositionColor(user.position))}
        >
          {t.users.positions[user.position]}
        </Badge>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <div className="flex items-center gap-2">
          {user.role?.name ? (
            <Badge variant="secondary" className="text-xs font-normal">
              {user.role.name}
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="text-xs font-normal text-amber-600 border-amber-500/30 bg-amber-500/10"
            >
              بدون دور
            </Badge>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => onViewPermissions(user)}
          >
            <Lock className="ml-1 size-3" />
            عرض
          </Button>
        </div>
      </TableCell>
      <TableCell className="hidden lg:table-cell">
        {user.lastLogin ? (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="size-3.5 shrink-0" />
            <span>
              {format(new Date(user.lastLogin), "dd MMM yyyy - HH:mm", {
                locale: ar,
              })}
            </span>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">لم يسجل دخول بعد</span>
        )}
      </TableCell>
      <TableCell className="hidden sm:table-cell">
        <Badge
          variant={user.isActive ? "default" : "secondary"}
          className={cn(
            user.isActive
              ? "bg-success/10 text-success border-success/20"
              : "bg-muted text-muted-foreground",
          )}
        >
          {user.isActive ? t.labels.active : t.labels.inactive}
        </Badge>
      </TableCell>
      <TableCell>
        {user.role?.name === 'Owner' ? (
          <Badge variant="secondary" className="text-xs">
            Owner
          </Badge>
        ) : canWrite ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-8">
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onEdit(user)}>
                <Pencil className="ml-2 size-4" />
                {t.actions.edit}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onResetPassword(user)}>
                <KeyRound className="ml-2 size-4" />
                تغيير كلمة المرور
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onCopyLoginLink(user)}>
                <Link2 className="ml-2 size-4" />
                نسخ رابط الدخول
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onViewPermissions(user)}>
                <Lock className="ml-2 size-4" />
                الصلاحيات
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onToggleActive(user)}>
                {user.isActive ? (
                  <>
                    <XCircle className="ml-2 size-4" />
                    تعطيل
                  </>
                ) : (
                  <>
                    <CheckCircle className="ml-2 size-4" />
                    تفعيل
                  </>
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => onDelete(user)}
              >
                <Trash2 className="ml-2 size-4" />
                {t.actions.delete}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs"
            onClick={() => onViewPermissions(user)}
          >
            <Lock className="ml-1 size-3" />
            الصلاحيات
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

// =============================================================================
// Main Users Page Component
// =============================================================================

interface CredentialsInfo {
  name: string;
  phone: string;
  password: string;
  roleName?: string;
  branchName?: string;
}

export function UsersPage() {
  const { t } = useTranslation();
  const { tenant, hasPermission } = useAuth();
  const canWrite = hasPermission("users", "write");
  const [users, setUsers] = React.useState<User[]>([]);
  const [roles, setRoles] = React.useState<Role[]>([]);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [filterPosition, setFilterPosition] = React.useState<
    UserPosition | "all"
  >("all");
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = React.useState(false);
  const [isPermissionsOpen, setIsPermissionsOpen] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<User | undefined>();
  const [deletingUser, setDeletingUser] = React.useState<User | undefined>();
  const [viewingUser, setViewingUser] = React.useState<User | undefined>();
  const [resetPasswordUser, setResetPasswordUser] = React.useState<User | undefined>();
  const [newPassword, setNewPassword] = React.useState("");
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [isResettingPassword, setIsResettingPassword] = React.useState(false);
  const [credentialsInfo, setCredentialsInfo] = React.useState<CredentialsInfo | null>(null);
  const [copiedField, setCopiedField] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isFetching, setIsFetching] = React.useState(true);

  const fetchUsers = React.useCallback(async () => {
    try {
      setIsFetching(true);
      const data = await apiClient.get<{ data: User[]; total: number }>(
        "/users?take=500",
      );
      setUsers(data.data);
    } catch (error) {
      console.error("Failed to fetch users:", error);
      toast.error(t.messages.error.fetchFailed);
    } finally {
      setIsFetching(false);
    }
  }, [t]);

  const fetchRoles = React.useCallback(async () => {
    // Only fetch roles if user has permission
    if (!hasPermission("roles", "read")) {
      return;
    }
    try {
      const data = await apiClient.get<Role[]>("/roles");
      setRoles(data || []);
    } catch (error) {
      console.error("Failed to fetch roles:", error);
      // Don't show toast for permission errors
    }
  }, [hasPermission]);

  React.useEffect(() => {
    fetchUsers();
    fetchRoles();
  }, [fetchUsers, fetchRoles]);

  const filteredUsers = React.useMemo(() => {
    let result = users;

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (u) => u.name.toLowerCase().includes(query) || u.phone.includes(query),
      );
    }

    if (filterPosition !== "all") {
      result = result.filter((u) => u.position === filterPosition);
    }

    return result;
  }, [users, searchQuery, filterPosition]);

  const stats = React.useMemo(() => {
    const active = users.filter((u) => u.isActive).length;
    const admins = users.filter((u) => u.position === "admin").length;
    return { total: users.length, active, admins };
  }, [users]);

  const handleAddNew = () => {
    setEditingUser(undefined);
    setIsFormOpen(true);
  };

  const handleEdit = (user: User) => {
    setEditingUser(user);
    setIsFormOpen(true);
  };

  const handleDelete = (user: User) => {
    setDeletingUser(user);
    setIsDeleteOpen(true);
  };

  const handleViewPermissions = (user: User) => {
    setViewingUser(user);
    setIsPermissionsOpen(true);
  };

  const loginUrl = React.useMemo(
    () => getUserLoginUrl(tenant?.subdomain),
    [tenant?.subdomain],
  );

  const copyText = async (text: string, label: string, fieldKey?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (fieldKey) {
        setCopiedField(fieldKey);
        window.setTimeout(() => setCopiedField(null), 2000);
      }
      toast.success(`تم نسخ ${label}`);
    } catch {
      toast.error("تعذر النسخ التلقائي");
    }
  };

  const handleCopyLoginLink = () => {
    copyText(loginUrl, "رابط دخول المستخدمين", "login-url");
  };

  const handleOpenResetPassword = (user: User) => {
    setResetPasswordUser(user);
    setNewPassword("");
    setShowNewPassword(false);
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPasswordUser) return;
    const trimmed = newPassword.trim();
    if (!trimmed) {
      toast.error("أدخل كلمة المرور الجديدة");
      return;
    }
    if (trimmed.length < 6) {
      toast.error("كلمة المرور يجب أن تكون 6 أحرف على الأقل");
      return;
    }

    setIsResettingPassword(true);
    try {
      const updated = await apiClient.patch<User>(
        `/users/${resetPasswordUser.id}`,
        { password: trimmed },
      );
      setUsers((prev) =>
        prev.map((u) => (u.id === resetPasswordUser.id ? updated : u)),
      );
      toast.success("تم تحديث كلمة المرور بنجاح");
      setCredentialsInfo({
        name: updated.name,
        phone: updated.phone,
        password: trimmed,
        roleName: updated.role?.name,
        branchName: updated.branch?.name,
      });
      setResetPasswordUser(undefined);
      setNewPassword("");
    } catch (error: unknown) {
      console.error("Failed to reset password:", error);
      const message = error instanceof Error ? error.message : "";
      toast.error(message || t.messages.error.updateFailed);
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleToggleActive = async (user: User) => {
    try {
      await apiClient.patch(`/users/${user.id}`, { isActive: !user.isActive });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === user.id ? { ...u, isActive: !user.isActive } : u,
        ),
      );
      toast.success(user.isActive ? "تم تعطيل المستخدم" : "تم تفعيل المستخدم");
    } catch (error) {
      console.error("Failed to toggle user active status:", error);
      toast.error(t.messages.error.updateFailed);
    }
  };

  const handleSubmit = async (data: UserFormData) => {
    setIsLoading(true);
    try {
      if (editingUser) {
        const result = await apiClient.patch<User>(
          `/users/${editingUser.id}`,
          data,
        );
        setUsers((prev) =>
          prev.map((u) => (u.id === editingUser.id ? result : u)),
        );
        toast.success(t.messages.success.updated);
        if (data.password) {
          setCredentialsInfo({
            name: result.name,
            phone: result.phone,
            password: data.password,
            roleName: result.role?.name,
            branchName: result.branch?.name,
          });
        }
      } else {
        const result = await apiClient.post<User>("/users", data);
        setUsers((prev) => [result, ...prev]);
        toast.success(t.messages.success.created);
        if (data.password) {
          setCredentialsInfo({
            name: result.name,
            phone: result.phone,
            password: data.password,
            roleName: result.role?.name,
            branchName: result.branch?.name,
          });
        }
      }
      setIsFormOpen(false);
      setEditingUser(undefined);
    } catch (error: unknown) {
      console.error("Failed to save user:", error);
      const message = error instanceof Error ? error.message : "";
      toast.error(message || t.messages.error.saveFailed);
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUser) return;
    try {
      await apiClient.delete(`/users/${deletingUser.id}`);
      setUsers((prev) => prev.filter((u) => u.id !== deletingUser.id));
      toast.success(t.messages.success.deleted);
    } catch (error) {
      console.error("Failed to delete user:", error);
      toast.error(t.messages.error.deleteFailed);
    } finally {
      setDeletingUser(undefined);
    }
  };

  const positions: UserPosition[] = [
    "admin",
    "manager",
    "cashier",
    "accountant",
    "receptionist",
    "viewer",
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold">{t.users.title}</h2>
          <p className="text-muted-foreground">إدارة المستخدمين والصلاحيات</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handleCopyLoginLink}>
            {copiedField === "login-url" ? (
              <Check className="ml-1.5 size-4 text-emerald-600" />
            ) : (
              <Link2 className="ml-1.5 size-4" />
            )}
            نسخ رابط دخول الموظفين
          </Button>
          {canWrite && (
            <Button onClick={handleAddNew}>
              <Plus className="ml-1 size-4" />
              {t.users.addNew}
            </Button>
          )}
        </div>
      </div>

      {/* Staff Login Guide Banner */}
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <KeyRound className="size-5" />
            </div>
            <div className="space-y-0.5">
              <p className="text-sm font-semibold">
                طريقة دخول مستخدمي النظام: رقم الهاتف + كلمة المرور (بدون رمز تحقق)
              </p>
              <p className="text-xs text-muted-foreground">
                يدخل الموظف عبر صفحة دخول الموظفين:{" "}
                <span className="font-mono text-foreground" dir="ltr">
                  {loginUrl}
                </span>
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={handleCopyLoginLink}
            >
              {copiedField === "login-url" ? (
                <Check className="size-3.5 text-emerald-600" />
              ) : (
                <Copy className="size-3.5" />
              )}
              نسخ الرابط
            </Button>
            <Button type="button" variant="ghost" size="sm" className="gap-1.5" asChild>
              <a href="/user-login" target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" />
                فتح الصفحة
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-4 p-4">
            <div className="flex size-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Shield className="size-6" />
            </div>
            <div>
              <p className="text-2xl font-bold">{stats.total}</p>
              <p className="text-sm text-muted-foreground">إجمالي المستخدمين</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-4">
            <div className="flex size-12 items-center justify-center rounded-lg bg-success/10 text-success">
              <CheckCircle className="size-6" />
            </div>
            <div>
              <p className="text-2xl font-bold">{stats.active}</p>
              <p className="text-sm text-muted-foreground">مستخدمين نشطين</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-4">
            <div className="flex size-12 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
              <Lock className="size-6" />
            </div>
            <div>
              <p className="text-2xl font-bold">{stats.admins}</p>
              <p className="text-sm text-muted-foreground">مديري النظام</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm">
          <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t.users.searchPlaceholder}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pr-9"
          />
        </div>

        <Select
          value={filterPosition}
          onValueChange={(value) =>
            setFilterPosition(value as UserPosition | "all")
          }
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="تصفية حسب المنصب" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t.labels.all}</SelectItem>
            {positions.map((position) => (
              <SelectItem key={position} value={position}>
                {t.users.positions[position]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {isFetching ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="mt-4 text-sm text-muted-foreground">
                {t.messages.loading}
              </p>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Shield className="size-12 text-muted-foreground/50" />
              <p className="mt-4 text-lg font-medium">
                {t.messages.empty.noData}
              </p>
              <p className="text-sm text-muted-foreground">
                {searchQuery || filterPosition !== "all"
                  ? t.messages.empty.noResults
                  : "ابدأ بإضافة مستخدم جديد"}
              </p>
              {!searchQuery && filterPosition === "all" && (
                <Button className="mt-4" onClick={handleAddNew}>
                  <Plus className="ml-1 size-4" />
                  {t.users.addNew}
                </Button>
              )}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.users.name}</TableHead>
                  <TableHead>{t.users.position}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {t.users.roles}
                  </TableHead>
                  <TableHead className="hidden lg:table-cell">
                    {t.users.lastLogin}
                  </TableHead>
                  <TableHead className="hidden sm:table-cell">
                    {t.labels.status}
                  </TableHead>
                  <TableHead className="w-[60px]">{t.table.actions}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.map((user) => (
                  <UserRow
                    key={user.id}
                    user={user}
                    onEdit={handleEdit}
                    onResetPassword={handleOpenResetPassword}
                    onCopyLoginLink={handleCopyLoginLink}
                    onDelete={handleDelete}
                    onToggleActive={handleToggleActive}
                    onViewPermissions={handleViewPermissions}
                    canWrite={canWrite}
                  />
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Form Modal */}
      <ResponsiveModal
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        title={editingUser ? t.users.editUser : t.users.addNew}
        description={
          editingUser
            ? "تعديل بيانات المستخدم والصلاحيات"
            : "إضافة مستخدم جديد للنظام"
        }
        className="sm:max-w-[600px]"
        dismissible={false}
      >
        <UserForm
          user={editingUser}
          roles={roles}
          onSubmit={handleSubmit}
          onCancel={() => setIsFormOpen(false)}
          isLoading={isLoading}
        />
      </ResponsiveModal>

      {/* Reset Password Modal */}
      <ResponsiveModal
        open={Boolean(resetPasswordUser)}
        onOpenChange={(open) => {
          if (!open) {
            setResetPasswordUser(undefined);
            setNewPassword("");
          }
        }}
        title={`تغيير كلمة مرور ${resetPasswordUser?.name || ""}`}
        description="تعيين كلمة مرور جديدة للمستخدم ليتمكن من تسجيل الدخول برقم هاتفه"
      >
        {resetPasswordUser && (
          <form onSubmit={handleConfirmResetPassword} className="space-y-4">
            <div className="rounded-lg bg-muted p-3 text-sm">
              <p className="font-medium">{resetPasswordUser.name}</p>
              <p className="text-xs text-muted-foreground" dir="ltr">
                {resetPasswordUser.phone}
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="reset-password">كلمة المرور الجديدة</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs text-primary"
                  onClick={() => {
                    setNewPassword(generateRandomPassword());
                    setShowNewPassword(true);
                  }}
                >
                  <RefreshCw className="size-3" />
                  توليد كلمة مرور
                </Button>
              </div>
              <div className="relative">
                <Input
                  id="reset-password"
                  type={showNewPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="6 أحرف على الأقل"
                  minLength={6}
                  className="pl-10 text-left"
                  dir="ltr"
                  autoFocus
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute left-1 top-1/2 -translate-y-1/2 size-8"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                >
                  {showNewPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </Button>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button
                type="submit"
                className="flex-1"
                disabled={isResettingPassword}
              >
                {isResettingPassword ? t.messages.loading : t.actions.save}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setResetPasswordUser(undefined);
                  setNewPassword("");
                }}
              >
                {t.actions.cancel}
              </Button>
            </div>
          </form>
        )}
      </ResponsiveModal>

      {/* Login Credentials Share Modal */}
      <ResponsiveModal
        open={Boolean(credentialsInfo)}
        onOpenChange={(open) => {
          if (!open) setCredentialsInfo(null);
        }}
        title="بيانات دخول المستخدم جاهزة"
        description="أرسل هذه البيانات للمستخدم ليسجّل دخوله برقم الهاتف وكلمة المرور"
      >
        {credentialsInfo && (
          <div className="space-y-4">
            <div className="space-y-2.5 rounded-lg border bg-muted/40 p-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">المستخدم:</span>
                <span className="font-medium">
                  {credentialsInfo.name}
                  {credentialsInfo.roleName ? ` (${credentialsInfo.roleName})` : ""}
                </span>
              </div>
              {credentialsInfo.branchName && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">الفرع:</span>
                  <span className="font-medium">{credentialsInfo.branchName}</span>
                </div>
              )}
              {tenant?.subdomain && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">رمز الورشة:</span>
                  <span className="font-mono font-medium" dir="ltr">
                    {tenant.subdomain}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">رقم الهاتف:</span>
                <span className="font-mono font-medium" dir="ltr">
                  {credentialsInfo.phone}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">كلمة المرور:</span>
                <span className="font-mono font-semibold text-primary" dir="ltr">
                  {credentialsInfo.password}
                </span>
              </div>
              <Separator />
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground">رابط الدخول:</span>
                <p className="break-all font-mono text-xs text-foreground" dir="ltr">
                  {loginUrl}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                className="flex-1 gap-1.5"
                onClick={() => {
                  const lines = [
                    `مرحباً ${credentialsInfo.name}، بيانات الدخول الخاصة بك:`,
                    `رابط الدخول: ${loginUrl}`,
                    ...(tenant?.subdomain ? [`الورشة: ${tenant.subdomain}`] : []),
                    ...(credentialsInfo.branchName
                      ? [`الفرع: ${credentialsInfo.branchName}`]
                      : []),
                    `رقم الهاتف: ${credentialsInfo.phone}`,
                    `كلمة المرور: ${credentialsInfo.password}`,
                  ];
                  copyText(lines.join("\n"), "كل بيانات الدخول", "all-creds");
                }}
              >
                {copiedField === "all-creds" ? (
                  <Check className="size-4" />
                ) : (
                  <Copy className="size-4" />
                )}
                نسخ كل بيانات الدخول
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCredentialsInfo(null)}
              >
                {t.actions.close}
              </Button>
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* Permissions View Modal */}
      <ResponsiveModal
        open={isPermissionsOpen}
        onOpenChange={setIsPermissionsOpen}
        title={`صلاحيات ${viewingUser?.name || ""}`}
        description="عرض صلاحيات الوصول للمستخدم"
      >
        {viewingUser && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 rounded-lg bg-muted">
              <Avatar className="size-10">
                <AvatarFallback className="bg-primary text-primary-foreground">
                  {viewingUser.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="font-medium">{viewingUser.name}</p>
                <p className="text-sm text-muted-foreground">
                  {t.users.positions[viewingUser.position]}
                </p>
              </div>
            </div>
            <PermissionGrid
              permissions={viewingUser.role?.permissions || []}
              onChange={() => { }}
              readonly
            />
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setIsPermissionsOpen(false)}
            >
              {t.actions.close}
            </Button>
          </div>
        )}
      </ResponsiveModal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title={t.users.deleteUser}
        description={`${t.users.deleteConfirm} "${deletingUser?.name}"`}
        confirmText={t.actions.delete}
        cancelText={t.actions.cancel}
        onConfirm={handleConfirmDelete}
        variant="destructive"
      />
    </div>
  );
}
