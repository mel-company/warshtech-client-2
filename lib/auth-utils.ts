/**
 * Authentication utilities for handling credential cleanup and redirects
 */

const LOGIN_PATH_KEY = "auth_login_path";

export function saveLoginPath(path: "/login" | "/user-login") {
  if (typeof window !== "undefined") {
    localStorage.setItem(LOGIN_PATH_KEY, path);
  }
}

export function getPreferredLoginPath(): "/login" | "/user-login" {
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem(LOGIN_PATH_KEY);
    if (saved === "/user-login" || saved === "/login") {
      return saved;
    }
  }
  return "/login";
}

export function cleanCredentialsAndRedirect(redirectTo?: string) {
  if (typeof window !== "undefined") {
    const target = redirectTo || getPreferredLoginPath();

    // Clear all authentication-related data
    localStorage.removeItem("auth_user");
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("auth_tenant");
    localStorage.removeItem("tenant_id");
    localStorage.removeItem(LOGIN_PATH_KEY);

    // Redirect to auth page
    window.location.href = target;
  }
}

export function isTokenRefreshError(error: any): boolean {
  return error?.message === "TOKEN_REFRESH_FAILED";
}
