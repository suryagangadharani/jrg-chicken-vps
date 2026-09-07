import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/lib/api-client";
import { Eye, EyeOff, AlertTriangle, CheckCircle2, Lock } from "lucide-react";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Reset password — JRG Chicken" },
      { name: "description", content: "Choose a new password for your JRG Chicken account securely." },
      { property: "og:title", content: "Reset password — JRG Chicken" },
      { property: "og:description", content: "Securely reset your JRG Chicken account password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [token, setToken] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(true);
  const [tokenValid, setTokenValid] = useState<boolean | null>(null);
  const [tokenError, setTokenError] = useState<string>("");

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const nav = useNavigate();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const urlParams = new URLSearchParams(window.location.search);
    const urlToken = urlParams.get("token");

    if (!urlToken) {
      setVerifying(false);
      setTokenValid(false);
      setTokenError("No reset token provided. Please request a new password reset link.");
      return;
    }

    setToken(urlToken);

    (async () => {
      try {
        const res = await apiClient.auth.verifyResetToken(urlToken);
        if (res.valid) {
          setTokenValid(true);
        } else {
          setTokenValid(false);
          setTokenError(res.error || "This password reset link is invalid or has expired. Please request a new password reset link.");
        }
      } catch (err: any) {
        setTokenValid(false);
        setTokenError(err?.message || "This password reset link is invalid or has expired. Please request a new password reset link.");
      } finally {
        setVerifying(false);
      }
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return toast.error("Invalid or missing reset token");
    if (password.length < 6) return toast.error("Password must be at least 6 characters long");
    if (password !== confirm) return toast.error("Passwords do not match. Please verify.");

    setLoading(true);
    try {
      const res = await apiClient.auth.resetPassword({ token, password });
      setLoading(false);
      setSuccess(true);
      toast.success(res.message || "Password updated successfully!");
    } catch (err: any) {
      setLoading(false);
      toast.error(err?.message || "Failed to update password. Link may have expired.");
    }
  };

  return (
    <div className="min-h-screen bg-warm flex flex-col">
      <Navbar />
      <main className="mx-auto flex-1 max-w-md w-full px-4 py-10 flex items-center justify-center">
        <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-elegant w-full">
          {verifying ? (
            <div className="py-12 text-center space-y-3">
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
              <p className="text-sm text-muted-foreground">Verifying password reset link…</p>
            </div>
          ) : success ? (
            <div className="space-y-5 text-center py-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 shadow-sm">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold">Password Updated</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Your JRG Chicken account password has been updated successfully. You can now sign in using your new password.
                </p>
              </div>
              <Button
                type="button"
                onClick={() => nav({ to: "/auth" })}
                className="w-full bg-hero shadow-elegant py-6 font-semibold"
              >
                Sign In to Your Account
              </Button>
            </div>
          ) : tokenValid === false ? (
            <div className="space-y-5 text-center py-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400 shadow-sm">
                <AlertTriangle className="h-8 w-8" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold">Invalid or Expired Link</h1>
                <p className="mt-2 text-sm text-muted-foreground">{tokenError}</p>
              </div>
              <Button
                type="button"
                onClick={() => nav({ to: "/auth" })}
                className="w-full bg-hero shadow-elegant py-6 font-semibold"
              >
                Request a new reset link
              </Button>
            </div>
          ) : (
            <div>
              <div className="text-center space-y-1">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary mb-3">
                  <Lock className="h-6 w-6" />
                </div>
                <h1 className="font-display text-2xl font-bold">Reset your password</h1>
                <p className="text-xs text-muted-foreground">
                  Enter a new strong password for your JRG Chicken account below.
                </p>
              </div>

              <form onSubmit={submit} className="mt-6 space-y-4">
                <div>
                  <Label htmlFor="np-pass">New password *</Label>
                  <div className="relative mt-1">
                    <Input
                      id="np-pass"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <Label htmlFor="np-confirm">Confirm new password *</Label>
                  <div className="relative mt-1">
                    <Input
                      id="np-confirm"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      placeholder="Re-enter new password"
                      className="pr-10"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-accent/40 p-3 text-xs text-muted-foreground space-y-1">
                  <p className="font-medium text-foreground">Password requirements:</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    <li>Minimum 6 characters</li>
                    <li>Must match password confirmation</li>
                  </ul>
                </div>

                <Button type="submit" disabled={loading} className="w-full bg-hero shadow-elegant py-6 font-semibold">
                  {loading ? "Updating password…" : "Update password"}
                </Button>

                <div className="text-center pt-2">
                  <Link to="/auth" className="text-xs text-muted-foreground hover:text-foreground underline">
                    Back to Sign In
                  </Link>
                </div>
              </form>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
