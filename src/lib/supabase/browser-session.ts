import type { CookieOptions } from "@supabase/ssr"

// A new name stops the app from accepting the previous persistent cookies.
export const browserSessionCookie = { name: "sosal-browser-auth-v1", path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production" } as const

export function browserSessionOptions(options: CookieOptions): CookieOptions {
  if (options.maxAge !== undefined && options.maxAge <= 0) return options
  // The SDK supplies a long Max-Age on every creation and refresh. Remove it
  // at the storage boundary, without changing token validation or deletion.
  const session = { ...options }
  delete session.maxAge
  delete session.expires
  return session
}
