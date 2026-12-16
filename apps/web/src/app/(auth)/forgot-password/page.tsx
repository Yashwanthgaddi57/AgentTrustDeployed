"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Check, Loader2, Mail, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestPasswordReset } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [devResetToken, setDevResetToken] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setDevResetToken(null);
    setPending(true);
    try {
      const result = await requestPasswordReset(email.trim());
      setMessage(result.message || "If the account exists, a reset link has been issued.");
      if (result.reset_token) setDevResetToken(result.reset_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request a password reset.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <Card>
        <CardHeader className="space-y-1">
          <CardTitle className="text-lg">Forgot password</CardTitle>
          <CardDescription>
            Enter your account email. If it matches an account, we will send a reset link that expires in 30
            minutes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="forgot-email">Email</Label>
              <Input
                id="forgot-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@company.com"
              />
            </div>
            {error ? (
              <p className="flex items-start gap-1.5 rounded-md border border-red-500/25 bg-red-500/5 p-2.5 text-[11px] text-red-600 dark:text-red-400">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
              </p>
            ) : null}
            {message ? (
              <p className="flex items-start gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/5 p-2.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {message}
              </p>
            ) : null}
            {devResetToken ? (
              <p className="rounded-md border border-border bg-muted/40 p-2.5 text-[11px] leading-5 text-muted-foreground">
                Development mode has no email transport.{" "}
                <Link
                  href={`/reset-password?token=${encodeURIComponent(devResetToken)}`}
                  className="font-medium text-primary hover:underline"
                >
                  Open the reset link
                </Link>
              </p>
            ) : null}
            <Button type="submit" className="w-full" disabled={pending || email.trim().length === 0}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
              Send reset link
            </Button>
          </form>
          <p className="text-center text-[11px] text-muted-foreground">
            <Link href="/login" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              <ArrowLeft className="h-3 w-3" /> Back to sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
