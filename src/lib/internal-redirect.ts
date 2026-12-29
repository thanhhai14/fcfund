export type InternalRedirectOriginEnv = {
  APP_URL?: string;
  APP_ALLOWED_ORIGINS?: string;
  NODE_ENV?: string;
};

type RequestLike = {
  url?: string;
  headers?: Pick<Headers, "get">;
};

const UNSPECIFIED_HOSTNAMES = new Set([
  "0.0.0.0",
  "::",
  "[::]",
  "0:0:0:0:0:0:0:0",
  "[0:0:0:0:0:0:0:0]",
]);

const DEV_LOOPBACK_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
]);

function normalizeHostname(hostname: string) {
  return hostname.trim().toLowerCase();
}

function parseConfiguredOrigin(rawValue: string, envName: string): string {
  const trimmed = rawValue.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${envName} không phải là URL hợp lệ.`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`${envName} phải dùng giao thức http hoặc https.`);
  }

  if (parsed.username || parsed.password) {
    throw new Error(`${envName} không được chứa thông tin đăng nhập.`);
  }

  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error(`${envName} chỉ được khai báo origin (giao thức, tên miền, cổng).`);
  }

  if (UNSPECIFIED_HOSTNAMES.has(normalizeHostname(parsed.hostname))) {
    throw new Error(`${envName} không được dùng địa chỉ lắng nghe nội bộ (${parsed.hostname}).`);
  }

  return parsed.origin;
}

function parseCandidateRequestOrigin(request?: RequestLike): string | null {
  if (!request?.headers) return null;

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host")?.split(",")[0]?.trim();
  if (!host) return null;

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const protocol = forwardedProto === "http" || forwardedProto === "https"
    ? forwardedProto
    : host.startsWith("localhost") || host.startsWith("127.0.0.1")
      ? "http"
      : "https";

  try {
    const parsed = new URL(`${protocol}://${host}`);
    if (parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
      return null;
    }
    if (UNSPECIFIED_HOSTNAMES.has(normalizeHostname(parsed.hostname))) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function parseDevLoopbackOrigin(request?: RequestLike): string | null {
  if (!request?.url) return null;
  try {
    const parsed = new URL(request.url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!DEV_LOOPBACK_HOSTNAMES.has(normalizeHostname(parsed.hostname))) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolveInternalRedirectOrigin(
  request?: RequestLike,
  env: InternalRedirectOriginEnv = process.env,
): string {
  const configuredAppUrl = env.APP_URL?.trim() ?? "";

  if (!configuredAppUrl) {
    if (env.NODE_ENV !== "production") {
      const loopbackOrigin = parseDevLoopbackOrigin(request);
      if (loopbackOrigin) return loopbackOrigin;
    }
    throw new Error("APP_URL chưa được cấu hình hợp lệ cho chuyển hướng nội bộ.");
  }

  const primaryOrigin = parseConfiguredOrigin(configuredAppUrl, "APP_URL");
  const allowedOrigins = new Set<string>([primaryOrigin]);

  const rawExtraOrigins = env.APP_ALLOWED_ORIGINS?.trim();
  if (rawExtraOrigins) {
    for (const entry of rawExtraOrigins.split(",")) {
      const value = entry.trim();
      if (!value) continue;
      allowedOrigins.add(parseConfiguredOrigin(value, "APP_ALLOWED_ORIGINS"));
    }
  }

  if (allowedOrigins.size > 1) {
    const candidate = parseCandidateRequestOrigin(request);
    if (candidate && allowedOrigins.has(candidate)) {
      return candidate;
    }
  }

  return primaryOrigin;
}

export function buildInternalRedirectUrl(
  path: string,
  request?: RequestLike,
  env: InternalRedirectOriginEnv = process.env,
): URL {
  if (
    !path
    || !path.startsWith("/")
    || path.startsWith("//")
    || path.includes("\\")
    || /[\u0000-\u001f\u007f]/.test(path)
  ) {
    throw new Error("Đường dẫn chuyển hướng nội bộ không hợp lệ.");
  }

  const origin = resolveInternalRedirectOrigin(request, env);
  const resolved = new URL(path, origin);

  if (resolved.origin !== origin || resolved.username || resolved.password) {
    throw new Error("URL chuyển hướng vượt ra ngoài địa chỉ gốc được phép.");
  }

  return resolved;
}
