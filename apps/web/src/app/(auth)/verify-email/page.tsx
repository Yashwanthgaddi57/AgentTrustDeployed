"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { verifyEmail } from "@/lib/api";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams?.get("token") ?? "";
  const started = useRef(false);
  const [state, setState] = useState<"pending" | "success" | "error">("pending");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) {
      setState("error");
      setError("This verification link is missing its token.");
      return;
    }
    verifyEmail(token)
      .then(() => setState("success"))
      .catch((err) => {
        setState("error");
        setError(err instanceof Error ? err.message : "Verification failed.");
      });
  }, [token]);

  return (
    <div className="w-full max-w-md p-8">
      <div className="rounded-xl border bg-card p-6 text-center">
        {state === "pending" ? (
          <>
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
            <p className="mt-4 text-sm font-medium">Verifying your email address…</p>
          </>
        ) : null}
        {state === "success" ? (
          <>
            <Check className="mx-auto h-8 w-8 text-emerald-500" />
            <p className="mt-4 text-sm font-medium">Your email address is verified.</p>
            <p className="mt-2 text-[12px] text-muted-foreground">
              You can now continue to your workspace.
            </p>
            <Link href="/dashboard" className="mt-4 inline-block text-[12px] font-medium text-primary hover:underline">
              Open dashboard
            </Link>
          </>
        ) : null}
        {state === "error" ? (
          <>
            <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
            <p className="mt-4 text-sm font-medium">Verification link is invalid, used or expired.</p>
            {error ? <p className="mt-2 text-[12px] text-muted-foreground">{error}</p> : null}
            <p className="mt-4 text-[12px] text-muted-foreground">
              <Link href="/login" className="font-medium text-primary hover:underline">
                Sign in
              </Link>{" "}
              or{" "}
              <Link href="/register" className="font-medium text-primary hover:underline">
                create a new account
              </Link>
              .
            </p>
          </>
        ) : null}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="w-full max-w-md p-8" />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
