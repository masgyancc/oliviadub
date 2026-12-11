import { checkAccountExistsAction } from "@/lib/actions/check-account-exists";
import { testIds } from "@/lib/e2e/test-ids";
import { Button, Input, useMediaQuery } from "@dub/ui";
import { signIn } from "next-auth/react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useContext, useRef, useState } from "react";
import { toast } from "sonner";
import {
  TURNSTILE_SITE_KEY,
  TurnstileHandle,
  TurnstileWidget,
} from "../turnstile-widget";
import { errorCodes, LoginFormContext } from "./login-form";

// BrewAds/BrewCC: one-step email + password login (no magic-link email, no second step).
// Accounts created with Google and without a password sign in with Google, or set a
// password through "Forgot password?".
export const EmailSignIn = ({ next }: { next?: string }) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const finalNext = next ?? searchParams?.get("next");
  const { isMobile } = useMediaQuery();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // CAPTCHA token for password login (Turnstile, when configured)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const captcha = useRef<TurnstileHandle>(null);

  const { setClickedMethod, clickedMethod, setLastUsedAuthMethod } =
    useContext(LoginFormContext);

  const { executeAsync, isPending } = useAction(checkAccountExistsAction, {
    onError: ({ error }) => {
      toast.error(error.serverError);
    },
  });

  const fail = (message: string, testId?: string) => {
    setClickedMethod(undefined);
    toast.error(message, testId ? { testId } : undefined);
  };

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!email || !password) {
          return fail(errorCodes["no-credentials"]);
        }
        if (TURNSTILE_SITE_KEY && !captchaToken) {
          return fail(errorCodes["captcha-failed"]);
        }

        setClickedMethod("email");

        // clear messages for accounts that can't use a password here
        const check = await executeAsync({ email });
        if (!check?.data) {
          setClickedMethod(undefined);
          return;
        }
        const { accountExists, hasPassword, requireSAML } = check.data;
        if (requireSAML) {
          return fail(errorCodes["require-saml-sso"]);
        }
        if (!accountExists) {
          return fail(
            "No account found with that email address.",
            testIds.auth.loginNoAccount,
          );
        }
        if (!hasPassword) {
          return fail(
            "This account has no password yet. Continue with Google, or use “Forgot password?” to set one.",
          );
        }

        const response = await signIn("credentials", {
          email,
          password,
          redirect: false,
          callbackUrl: finalNext || "/workspaces",
          ...(captchaToken && { turnstileToken: captchaToken }),
        });

        // a CAPTCHA token works once; get a fresh one for the next try
        captcha.current?.reset();
        setCaptchaToken(null);

        if (!response) {
          setClickedMethod(undefined);
          return;
        }

        if (response.error) {
          return fail(
            errorCodes[response.error] || response.error,
            response.error === "invalid-credentials"
              ? testIds.auth.loginInvalidCredentials
              : undefined,
          );
        }

        setLastUsedAuthMethod("email");
        router.push(response.url || finalNext || "/workspaces");
      }}
      className="flex flex-col gap-y-5"
    >
      <label>
        <span className="text-content-emphasis mb-2 block text-sm font-medium leading-none">
          Email
        </span>
        <Input
          id="email"
          name="email"
          type="email"
          autoFocus={!isMobile}
          placeholder="you@example.com"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>

      <label>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-content-emphasis block text-sm font-medium leading-none">
            Password
          </span>
          <Link
            href={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ""}`}
            className="text-content-subtle hover:text-content-emphasis text-xs leading-none underline underline-offset-2 transition-colors"
          >
            Forgot password?
          </Link>
        </div>
        <Input
          id="password"
          name="password"
          type="password"
          placeholder="Password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>

      <TurnstileWidget ref={captcha} onToken={setCaptchaToken} />

      <Button
        type="submit"
        data-testid={testIds.auth.loginSubmit}
        text="Log in"
        loading={clickedMethod === "email" || isPending}
        disabled={!!clickedMethod && clickedMethod !== "email"}
      />
    </form>
  );
};
