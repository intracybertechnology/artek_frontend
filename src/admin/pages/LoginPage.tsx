import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeftIcon, EyeIcon, EyeOffIcon, Loader2Icon } from "lucide-react";
import { useAuth } from "@/admin/lib/auth";
import { Alert } from "@/admin/components/ui/alert";
import { Button } from "@/admin/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/admin/components/ui/card";
import { Input } from "@/admin/components/ui/input";
import { Label } from "@/admin/components/ui/label";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showResetHint, setShowResetHint] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "Admin sign in | ARTEK Computers";
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email, password);
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm">
        <Link
          to="/"
          className="text-(--muted-foreground) hover:text-(--foreground) mb-4 inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          Back to website
        </Link>
        <p className="text-(--muted-foreground) mb-4 text-[11px] font-bold tracking-[0.2em] uppercase">ARTEK Computers</p>
        <Card className="bg-(--card)">
          <CardHeader>
            <CardTitle className="text-xl">Admin sign in</CardTitle>
            <CardDescription className="text-(--muted-foreground)">Review website enquiries and update their status.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pr-10 max-lg:pr-12"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute top-1/2 right-0 -translate-y-1/2 hover:bg-(--secondary) focus-visible:ring-(--ring)/50"
                  >
                    {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </Button>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowResetHint((v) => !v)}
                    className="text-(--primary) text-sm font-medium underline-offset-4 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                {showResetHint && (
                  <Alert className="bg-(--secondary)">Please contact your super admin to reset your password.</Alert>
                )}
              </div>

              {error && (
                <Alert
                  tone="destructive"
                  className="border-(--destructive)/30 bg-(--destructive)/5 text-(--destructive)"
                >
                  {error}
                </Alert>
              )}

              <Button type="submit" className="w-full bg-(--primary) text-white hover:bg-black" disabled={busy}>
                {busy && <Loader2Icon className="animate-spin" />}
                {busy ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
