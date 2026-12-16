"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetPassword } from "@/lib/api";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams?.get("token") ?? "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (newPassword.length < 12) {
      setError("Password must be at least 12 characters.");
      return;
    }
    if (!/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/\d/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
      setError("Password must include upper case, lower case, a number and a symbol.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setPending(true);
    try {
      await resetPassword(token, newPassword);
      setSuccess(true);
      setTimeout(() => router.push("/login"), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Password reset failed.");
      setPending(false);
    }
  }

  return (
    <div className="w-full max-w-md p-8">
      <Card>
        <CardHeader>
          <CardTitle>Reset your password</CardTitle>
          <CardDescription>Set a new password for your AgentTrust account.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!token ? (
            <p className="text-[12px] text-red-600">
              This reset link is missing its token. Request a new link from the{" "}
              <Link href="/forgot-password" className="underline hover:text-primary">
                forgot password page
              </Link>
              .
            </p>
          ) : null}

          {error ? (
            <p className="flex items-start gap-1.5 rounded-md border border-red-500/25 bg-red-500/5 p-2.5 text-[11px] text-red-600 dark:text-red-400">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
            </p>
          ) : null}

          {success ? (
            <p className="flex items-start gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/5 p-2.5 text-[11px] text-emerald-700 dark:text-emerald-400">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Password reset complete. All existing sessions were
              signed out. Redirecting to sign in…
            </p>
          ) : null}

          {!success && token ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="newPassword">New password</Label>
                <Input
                  id="newPassword"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword">Confirm password</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </div>
              <p className="text-[10.5px] leading-5 text-muted-foreground">
                At least 12 characters, upper and lower case, a number and a symbol.
              </p>
              <Button type="submit" disabled={pending} className="w-full">
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Set new password
              </Button>
              <p className="text-center text-[11px] text-muted-foreground">
                <Link href="/forgot-password" className="font-medium text-primary hover:underline">
                  Request a new reset link
                </Link>
              </p>
            </form>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="w-full max-w-md p-8" />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
