import { NextRequest, NextResponse } from "next/server";

const ROOT_DOMAIN = (
  process.env.NEXT_PUBLIC_ROOT_DOMAIN || "basraservices.com"
)
  .trim()
  .toLowerCase()
  .replace(/^https?:\/\//, "")
  .replace(/\/.*$/, "")
  .replace(/^www\./, "");

const AUTH_PATHS = new Set(["/login", "/register", "/user-login"]);

function isRootHost(hostname: string): boolean {
  const host = hostname.split(":")[0].trim().toLowerCase();
  return host === ROOT_DOMAIN || host === `www.${ROOT_DOMAIN}`;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!AUTH_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  if (isRootHost(request.nextUrl.hostname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/login", "/register", "/user-login"],
};
