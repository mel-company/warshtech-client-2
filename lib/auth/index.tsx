"use client";

import * as React from "react";
import type { AuthUser, AuthState } from "@/types";
import { apiClient, setTenantId, clearTenantId } from "@/lib/api";
import { cleanCredentialsAndRedirect, saveLoginPath } from "@/lib/auth-utils";
import { saveLastRegisteredTenant } from "@/lib/tenant-config";
import { readWorkshopSubdomain } from "@/lib/workshop-host";
import {
  hasReceptionistPermissions,
  hasReceptionistReadAccess,
} from "@/lib/reception-permissions";
import { hasPosNavAccess, hasPosSellAccess } from "@/lib/pos-permissions";

export interface TenantInfo {
  id: string;
  name: string;
  subdomain: string;
  logo?: string | null;
  countryCode?: string;
}

export interface LoginResult {
  success: boolean;
  error?: string;
  user?: AuthUser;
  tenant?: TenantInfo;
}

type AuthContextType = AuthState & {
  sendOTP: (phone: string, tenantId: string) => Promise<boolean>;
  verifyOTP: (phone: string, code: string, tenantId: string) => Promise<boolean>;
  login: (
    phone: string,
    password: string,
    tenantId: string,
  ) => Promise<boolean>;
  loginWithDetails: (
    phone: string,
    password: string,
    tenantId: string,
    loginPath?: "/login" | "/user-login",
  ) => Promise<LoginResult>;
  register: (
    data: RegisterData,
  ) => Promise<{ success: boolean; error?: string }>;
  logout: (redirectTo?: string) => void;
  hasPermission: (resource: string, level: "read" | "write") => boolean;
  pendingPhone: string | null;
  tenant: TenantInfo | null;
  setTenant: (tenant: TenantInfo) => void;
};

export interface RegisterData {
  tenantName: string;
  subdomain: string;
  userName: string;
  phone: string;
  password: string;
}

const AuthContext = React.createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<AuthState>({
    user: null,
    isAuthenticated: false,
    isLoading: true,
  });
  const [pendingPhone, setPendingPhone] = React.useState<string | null>(null);
  const [tenant, setTenantState] = React.useState<TenantInfo | null>(null);

  // Check for existing session on mount
  React.useEffect(() => {
    const storedUser = localStorage.getItem("auth_user");
    const storedTenant = localStorage.getItem("auth_tenant");
    const accessToken = localStorage.getItem("access_token");
    const storedTenantId = localStorage.getItem("tenant_id");
    const hostSubdomain = readWorkshopSubdomain();

    if (hostSubdomain) {
      let sessionSubdomain = "";
      if (storedTenant) {
        try {
          sessionSubdomain = (JSON.parse(storedTenant) as TenantInfo).subdomain;
        } catch {
          sessionSubdomain = "";
        }
      }
      if (
        storedUser &&
        accessToken &&
        sessionSubdomain &&
        sessionSubdomain !== hostSubdomain
      ) {
        localStorage.removeItem("auth_user");
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        localStorage.removeItem("auth_tenant");
        localStorage.removeItem("tenant_id");
        setTenantId(hostSubdomain);
        setState({ user: null, isAuthenticated: false, isLoading: false });
        return;
      }
      if (!storedUser || !accessToken) {
        setTenantId(hostSubdomain);
      }
    }

    if (storedUser && accessToken) {
      try {
        const user = JSON.parse(storedUser) as AuthUser;
        const tenant = storedTenant
          ? (JSON.parse(storedTenant) as TenantInfo)
          : null;
        if (tenant) {
          setTenantState(tenant);
          setTenantId(tenant.id);
        } else if (storedTenantId) {
          setTenantId(storedTenantId);
        }
        setState({ user, isAuthenticated: true, isLoading: false });

        // Fetch fresh user data from server to pick up permission changes
        apiClient
          .get<AuthUser>("/auth/me")
          .then((freshUser) => {
            localStorage.setItem("auth_user", JSON.stringify(freshUser));
            setState((prev) => ({
              ...prev,
              user: freshUser,
            }));
          })
          .catch(() => {
            // Silently ignore — cached data is still usable
          });
      } catch {
        setState({ user: null, isAuthenticated: false, isLoading: false });
      }
    } else {
      setState({ user: null, isAuthenticated: false, isLoading: false });
    }
  }, []);

  // Listen for user data updates from token refresh
  React.useEffect(() => {
    const handleUserUpdated = (e: Event) => {
      const user = (e as CustomEvent).detail as AuthUser;
      if (user) {
        setState((prev) => ({
          ...prev,
          user,
          isAuthenticated: true,
        }));
      }
    };
    window.addEventListener("auth_user_updated", handleUserUpdated);
    return () => window.removeEventListener("auth_user_updated", handleUserUpdated);
  }, []);

  const sendOTP = React.useCallback(
    async (phone: string, tenantId: string): Promise<boolean> => {
      try {
        await apiClient.post(
          "/auth/otp/send",
          { phone },
          { tenantId },
        );
        setPendingPhone(phone);
        return true;
      } catch (error) {
        console.error("OTP send failed:", error);
        return false;
      }
    },
    [],
  );

  const loginWithDetails = React.useCallback(
    async (
      phone: string,
      password: string,
      tenantId: string,
      loginPath: "/login" | "/user-login" = "/login",
    ): Promise<LoginResult> => {
      try {
        const response = await apiClient.post<{
          accessToken: string;
          refreshToken: string;
          tenant: TenantInfo;
          user: AuthUser;
        }>("/auth/login", { phone, password, tenantId }, { tenantId });
        localStorage.setItem("auth_user", JSON.stringify(response.user));
        localStorage.setItem("access_token", response.accessToken);
        localStorage.setItem("refresh_token", response.refreshToken);
        localStorage.setItem("auth_tenant", JSON.stringify(response.tenant));
        localStorage.setItem("tenant_id", response.tenant.id);
        saveLoginPath(loginPath);
        setTenantState(response.tenant);
        setTenantId(response.tenant.id);
        setState({
          user: response.user,
          isAuthenticated: true,
          isLoading: false,
        });
        return {
          success: true,
          user: response.user,
          tenant: response.tenant,
        };
      } catch (error: unknown) {
        console.error("Login failed:", error);
        const message =
          error instanceof Error ? error.message : undefined;
        return { success: false, error: message };
      }
    },
    [],
  );

  const login = React.useCallback(
    async (
      phone: string,
      password: string,
      tenantId: string,
    ): Promise<boolean> => {
      const result = await loginWithDetails(phone, password, tenantId);
      return result.success;
    },
    [loginWithDetails],
  );

  const register = React.useCallback(
    async (
      data: RegisterData,
    ): Promise<{ success: boolean; error?: string }> => {
      try {
        const response = await apiClient.post<{ subdomain: string }>(
          "/auth/register",
          data,
        );
        saveLastRegisteredTenant(response.subdomain);
        return { success: true };
      } catch (error: any) {
        const message = error?.response?.data?.message || "Registration failed";
        return {
          success: false,
          error: Array.isArray(message) ? message[0] : message,
        };
      }
    },
    [],
  );

  const verifyOTP = React.useCallback(
    async (
      phone: string,
      code: string,
      tenantId: string,
    ): Promise<boolean> => {
      try {
        const response = await apiClient.post<{
          accessToken: string;
          refreshToken: string;
          tenant: TenantInfo;
          user: AuthUser;
        }>("/auth/otp/verify", { phone, code }, { tenantId });
        localStorage.setItem("auth_user", JSON.stringify(response.user));
        localStorage.setItem("access_token", response.accessToken);
        localStorage.setItem("refresh_token", response.refreshToken);
        localStorage.setItem("auth_tenant", JSON.stringify(response.tenant));
        localStorage.setItem("tenant_id", response.tenant.id);
        saveLoginPath("/login");
        setTenantState(response.tenant);
        setTenantId(response.tenant.id);
        setState({
          user: response.user,
          isAuthenticated: true,
          isLoading: false,
        });
        setPendingPhone(null);
        return true;
      } catch (error) {
        console.error("OTP verify failed:", error);
        return false;
      }
    },
    [],
  );

  const logout = React.useCallback((redirectTo?: unknown) => {
    const target = typeof redirectTo === "string" ? redirectTo : undefined;
    clearTenantId();
    cleanCredentialsAndRedirect(target);
    setState({ user: null, isAuthenticated: false, isLoading: false });
    setPendingPhone(null);
    setTenantState(null);
  }, []);

  const setTenant = React.useCallback((newTenant: TenantInfo) => {
    setTenantState(newTenant);
    localStorage.setItem("auth_tenant", JSON.stringify(newTenant));
    setTenantId(newTenant.id);
  }, []);

  const hasPermission = React.useCallback(
    (resource: string, level: "read" | "write"): boolean => {
      if (!state.user) return false;

      if (state.user.role === "Owner") {
        return true;
      }

      if (resource === "reception") {
        const perms = state.user.permissions;
        if (level === "write") return hasReceptionistPermissions(perms);
        return hasReceptionistReadAccess(perms);
      }

      if (resource === "pos") {
        const perms = state.user.permissions ?? [];
        if (level === "write") return hasPosSellAccess(perms);
        return hasPosNavAccess(perms, state.user.role);
      }

      const resourceUpper = resource.toUpperCase();
      const readPerm = `${resourceUpper}_READ`;
      const writePerm = `${resourceUpper}_WRITE`;

      if (level === "read") {
        return (
          state.user.permissions.includes(readPerm) ||
          state.user.permissions.includes(writePerm)
        );
      }
      return state.user.permissions.includes(writePerm);
    },
    [state.user],
  );

  const value = React.useMemo<AuthContextType>(
    () => ({
      ...state,
      sendOTP,
      verifyOTP,
      login,
      loginWithDetails,
      register,
      logout,
      hasPermission,
      pendingPhone,
      tenant,
      setTenant,
    }),
    [
      state,
      sendOTP,
      verifyOTP,
      login,
      loginWithDetails,
      register,
      logout,
      hasPermission,
      pendingPhone,
      tenant,
      setTenant,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = React.useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
