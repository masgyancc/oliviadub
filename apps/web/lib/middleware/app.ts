import { NextRequest, NextResponse } from "next/server";
import {
  ONBOARDING_WINDOW_SECONDS,
  onboardingStepCache,
} from "../api/workspaces/onboarding-step-cache";
import {
  getUserAccess,
  isApproved,
  isMasterAdmin,
} from "../auth/platform-access";
import { EmbedMiddleware } from "./embed";
import { NewLinkMiddleware } from "./new-link";
import { appRedirect } from "./utils/app-redirect";
import { getDefaultWorkspace } from "./utils/get-default-workspace";
import { getUserViaToken } from "./utils/get-user-via-token";
import {
  clearSessionCookies,
  SESSION_ENDED_ERROR,
  sessionCookieNames,
} from "./utils/stale-session";
import { hasPendingInvites } from "./utils/has-pending-invites";
import { isTopLevelSettingsRedirect } from "./utils/is-top-level-settings-redirect";
import { parse } from "./utils/parse";
import { WorkspacesMiddleware } from "./workspaces";

const isPublicPath = (path: string) =>
  ["/share/", "/deeplink/", "/unsubscribe/", "/auth/reset-password/"].some(
    (p) => path.startsWith(p),
  );

export async function AppMiddleware(req: NextRequest) {
  const { path, fullPath, searchParamsString } = parse(req);

  if (path.startsWith("/embed")) {
    return EmbedMiddleware(req);
  }

  const user = await getUserViaToken(req);

  // BrewCC: a session cookie without a user (login past the 7-day limit) is removed, and
  // the login page says the session ended – otherwise logging in again is refused
  const staleCookies = user ? [] : sessionCookieNames(req);
  if (staleCookies.length) {
    const onAuthPage = [
      "/login",
      "/forgot-password",
      "/register",
      "/auth/saml",
    ].includes(path);
    if (onAuthPage || isPublicPath(path)) {
      const showNotice =
        path === "/login" && !req.nextUrl.searchParams.has("error");
      if (showNotice) {
        const url = req.nextUrl.clone();
        url.searchParams.set("error", SESSION_ENDED_ERROR);
        return clearSessionCookies(NextResponse.redirect(url), staleCookies);
      }
      return clearSessionCookies(
        NextResponse.rewrite(new URL(`/app.dub.co${fullPath}`, req.url)),
        staleCookies,
      );
    }
    return clearSessionCookies(
      NextResponse.redirect(
        new URL(
          `/login?error=${SESSION_ENDED_ERROR}${path === "/" ? "" : `&next=${encodeURIComponent(fullPath)}`}`,
          req.url,
        ),
      ),
      staleCookies,
    );
  }

  // if there's no user and the path is not a public page, redirect to /login
  if (
    !user &&
    path !== "/login" &&
    path !== "/forgot-password" &&
    path !== "/register" &&
    path !== "/auth/saml" &&
    !isPublicPath(path)
  ) {
    return NextResponse.redirect(
      new URL(
        `/login${path === "/" ? "" : `?next=${encodeURIComponent(fullPath)}`}`,
        req.url,
      ),
    );

    // if there's a user
  } else if (user && !isPublicPath(path)) {
    // BrewCC: accounts that are not approved only get the status page
    const access = await getUserAccess(user.id);
    if (!isApproved(access)) {
      if (path !== "/pending") {
        return NextResponse.redirect(new URL("/pending", req.url));
      }
      return NextResponse.rewrite(new URL(`/app.dub.co${fullPath}`, req.url));
    }
    if (path === "/pending") {
      return NextResponse.redirect(new URL("/", req.url));
    }
    // the admin area is server-checked again in its layout; this just avoids rendering it for others
    if (
      (path === "/admin" || path.startsWith("/admin/")) &&
      !isMasterAdmin(access)
    ) {
      return NextResponse.redirect(new URL("/", req.url));
    }

    // /new is a special path that creates a new link (or workspace if the user doesn't have one yet)
    if (path === "/new") {
      return NewLinkMiddleware(req, user);

      /* Onboarding redirects

        - User was created less than a day ago
        - User is not invited to a workspace (redirect straight to the workspace)
        - The path does not start with /onboarding
        - User doesn't have a default workspace
        - User has not completed the onboarding flow
      */
    } else if (
      new Date(user.createdAt).getTime() >
        Date.now() - ONBOARDING_WINDOW_SECONDS * 1000 &&
      !["/onboarding", "/account"].some((p) => path.startsWith(p)) &&
      path !== "/workspaces" &&
      !(await getDefaultWorkspace(user)) &&
      !(await hasPendingInvites({ req, user })) &&
      (await onboardingStepCache.get({ userId: user.id })) !== "completed"
    ) {
      let step = await onboardingStepCache.get({ userId: user.id });
      if (!step) {
        return NextResponse.redirect(new URL("/onboarding", req.url));
      } else if (step === "completed") {
        return WorkspacesMiddleware(req, user);
      }

      const defaultWorkspace = await getDefaultWorkspace(user);

      if (defaultWorkspace) {
        // Skip workspace step if user already has a workspace
        step = step === "workspace" ? "link" : step;
        return NextResponse.redirect(
          new URL(`/onboarding/${step}?workspace=${defaultWorkspace}`, req.url),
        );
      } else {
        return NextResponse.redirect(new URL("/onboarding", req.url));
      }

      // if the path is / or /login or /register, redirect to the default workspace
    } else if (
      [
        "/",
        "/login",
        "/register",
        "/links",
        "/analytics",
        "/events",
        "/upgrade",
        "/guides",
        "/wrapped",
        "/customers",
        "/settings",
      ].includes(path) ||
      path.startsWith("/customers/") ||
      path.startsWith("/settings/") ||
      isTopLevelSettingsRedirect(path)
    ) {
      return WorkspacesMiddleware(req, user);
    }

    const appRedirectPath = await appRedirect(path);
    if (appRedirectPath) {
      return NextResponse.redirect(
        new URL(`${appRedirectPath}${searchParamsString}`, req.url),
      );
    }
  }

  // otherwise, rewrite the path to /app
  return NextResponse.rewrite(new URL(`/app.dub.co${fullPath}`, req.url));
}
