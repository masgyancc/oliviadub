import { COOKIE_DOMAIN } from "@dub/utils";
import { NextRequest, NextResponse } from "next/server";

// BrewAds/BrewCC: when a login passes the 7-day limit (or its user is gone), the jwt
// callback empties the token but the session cookie stays. The middleware then sees no
// user and shows /login, while the server still finds a session and refuses to log in
// ("You are already logged in."). Such cookies are removed here.

export const SESSION_ENDED_ERROR = "session-ended";

// next-auth.session-token, its __Secure- form, and chunks (.0, .1, …) of a large token
const SESSION_COOKIE = /^(__Secure-)?next-auth\.session-token(\.\d+)?$/;

export function sessionCookieNames(req: NextRequest) {
  return req.cookies
    .getAll()
    .map((c) => c.name)
    .filter((name) => SESSION_COOKIE.test(name));
}

export function clearSessionCookies<T extends NextResponse>(
  res: T,
  names: string[],
) {
  const onVercel = !!process.env.VERCEL_URL;
  for (const name of names) {
    // same path/domain as the cookie was set with (see lib/auth/options), or it stays
    res.cookies.set(name, "", {
      path: "/",
      maxAge: 0,
      httpOnly: true,
      sameSite: "lax",
      secure: onVercel,
      ...(onVercel && { domain: COOKIE_DOMAIN }),
    });
  }
  return res;
}
