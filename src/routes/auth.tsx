import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/hooks/useAuth";
import { Eye, EyeOff } from "lucide-react";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sign in — JRG Chicken" },
      { name: "description", content: "Sign in to JRG Chicken with your mobile number, email, or Google account to order fresh exclusive chicken cuts." },
      { property: "og:title", content: "Sign in — JRG Chicken" },
      { property: "og:description", content: "Access your JRG Chicken account for online orders and order tracking." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const normalizePhone = (raw: string) => {
  let digits = (raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  return digits;
};

function GoogleAuthButton() {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Loading Google sign-in…");

  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
    const target = container.current;
    const unavailable = () => setStatus("Google sign-in is unavailable. Use email or phone.");
    if (!clientId || !target) {
      unavailable();
      return;
    }

    let active = true;
    let busy = false;
    async function signIn({ credential }: { credential: string }) {
      if (!active || busy || !credential) return;
      busy = true;
      setStatus("Signing in…");
      try {
        const { user } = await apiClient.auth.googleLogin({ credential });
        window.location.assign(user.role === "admin" ? "/admin" :
          user.role === "delivery_boy" ? "/delivery" : "/");
      } catch {
        busy = false;
        setStatus("Google sign-in failed. Try again or use email or phone.");
      }
    }

    const src = "https://accounts.google.com/gsi/client";
    const existing = document.querySelector<HTMLScriptElement>('script[src="' + src + '"]');
    const script = existing || document.createElement("script");
    const timer = window.setTimeout(unavailable, 15000);
    const render = () => {
      window.clearTimeout(timer);
      const id = (window as any).google?.accounts?.id;
      if (!id) return unavailable();
      id.initialize({ client_id: clientId, callback: signIn, auto_select: false });
      id.renderButton(target, { text: "continue_with", size: "large", theme: "outline" });
      setStatus("");
    };
    if ((window as any).google?.accounts?.id) {
      render();
    } else {
      script.addEventListener("load", render);
      script.addEventListener("error", unavailable);
      if (!existing) {
        script.src = src;
        script.async = true;
        document.head.appendChild(script);
      }
    }
    return () => {
      window.clearTimeout(timer);
      active = false;
      script.removeEventListener("load", render);
      script.removeEventListener("error", unavailable);
      target.replaceChildren();
    };
  }, []);

  return (
    <div className="grid justify-items-center gap-2">
      <div ref={container} />
      {status && <span role="status" className="text-sm">{status}</span>}
    </div>
  );
}

function AuthPage() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    if (user.role === "admin") {
      window.location.href = "/admin";
    } else if (user.role === "delivery_boy") {
      window.location.href = "/delivery";
    }
  }, [user]);

  return (
    <div className="min-h-screen bg-warm">
      <Navbar />
      <main className="mx-auto grid max-w-md px-4 py-8 md:px-6 md:py-10">
        <div className="rounded-3xl border border-border bg-card p-5 shadow-elegant sm:p-6 md:p-8">
          <h1 className="font-display text-2xl font-bold text-center sm:text-3xl">Welcome</h1>
          <p className="mt-1 text-center text-sm text-muted-foreground">
            Sign in with Google, mobile number, or email.
          </p>

          <div className="mt-5">
            <GoogleAuthButton />
          </div>

          <div className="relative my-5 flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <span className="relative bg-card px-3 text-xs uppercase tracking-wider text-muted-foreground">
              Or continue with
            </span>
          </div>

          <Tabs defaultValue="signin">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="signin">Sign In</TabsTrigger>
              <TabsTrigger value="signup">Sign Up</TabsTrigger>
            </TabsList>
            <TabsContent value="signin" className="mt-4"><SignIn /></TabsContent>
            <TabsContent value="signup" className="mt-4"><SignUp /></TabsContent>
          </Tabs>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function PasswordInput({ id, value, onChange, placeholder }: any) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        required
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        minLength={6}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        aria-label={show ? "Hide password" : "Show password"}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function ForgotPasswordModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return toast.error("Please enter your registered email address.");
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) return toast.error("Please enter a valid email address format.");

    setLoading(true);
    try {
      const res = await apiClient.auth.forgotPassword(cleanEmail);
      setLoading(false);
      setSubmitted(true);
      toast.success(res.message || "If an account exists with this email address, a password reset link has been sent.");
    } catch (err: any) {
      setLoading(false);
      toast.error(err?.message || "Failed to request password reset.");
    }
  };

  const handleClose = () => {
    setSubmitted(false);
    setEmail("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-center font-display">Forgot Password?</DialogTitle>
        </DialogHeader>
        {!submitted ? (
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <p className="text-xs text-muted-foreground text-center">
              Enter the email address associated with your JRG Chicken account and we&apos;ll send you a password reset link.
            </p>
            <div>
              <Label htmlFor="fp-email">Email address *</Label>
              <Input
                id="fp-email"
                type="email"
                required
                placeholder="customer@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={loading} className="w-full bg-hero shadow-elegant py-5 font-semibold">
              {loading ? "Sending..." : "Send Reset Link"}
            </Button>
            <div className="text-center pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="text-xs text-muted-foreground hover:text-foreground font-medium underline"
              >
                Back to Sign In
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4 pt-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="text-sm font-medium text-foreground">
              If an account exists with this email address, a password reset link has been sent.
            </p>
            <p className="text-xs text-muted-foreground">
              Please check your email inbox and spam folder. The link will expire in 60 minutes.
            </p>
            <Button type="button" onClick={handleClose} className="w-full bg-hero shadow-elegant">
              Back to Sign In
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SignIn() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const nav = useNavigate();
  const { refetchUser } = useAuth();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const inputVal = identifier.trim();
    if (!inputVal) return toast.error("Enter your mobile number or email");
    setLoading(true);

    try {
      const res = await apiClient.auth.login({ email: inputVal, password });
      await refetchUser();
      setLoading(false);

      const user = res.user;
      if (user?.role === "admin") {
        toast.success("Welcome Admin! Access granted.");
        window.location.href = "/admin";
      } else if (user?.role === "delivery_boy") {
        toast.success(`Welcome ${user?.full_name || "Delivery Partner"}! 🚴 Opening Delivery Dashboard...`);
        window.location.href = "/delivery";
      } else {
        toast.success(`Welcome back, ${user?.full_name || "customer"}! 🎉`);
        nav({ to: "/" });
      }
    } catch (err: any) {
      setLoading(false);
      toast.error(err?.message || "Sign in failed");
    }
  };

  return (
    <>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <Label htmlFor="si-identifier">Mobile number or Email</Label>
          <Input
            id="si-identifier"
            type="text"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="Mobile or email address"
          />
        </div>
        <div>
          <Label htmlFor="si-pass">Password</Label>
          <PasswordInput
            id="si-pass"
            value={password}
            onChange={(e: any) => setPassword(e.target.value)}
            placeholder="Your password"
          />
        </div>
        <div className="flex justify-end pt-0.5">
          <button
            type="button"
            onClick={() => setForgotOpen(true)}
            className="text-xs font-medium text-primary hover:underline focus:outline-none"
          >
            Forgot password?
          </button>
        </div>
        <Button type="submit" disabled={loading} className="w-full bg-hero shadow-elegant" size="lg">
          {loading ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <ForgotPasswordModal open={forgotOpen} onOpenChange={setForgotOpen} />
    </>
  );
}

function SignUp() {
  const [form, setForm] = useState({ full_name: "", phone: "", email: "", password: "", confirm: "" });
  const [loading, setLoading] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const nav = useNavigate();
  const { refetchUser } = useAuth();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accepted) return toast.error("Please check and accept the Terms & Conditions box");

    const cleanPhone = normalizePhone(form.phone);
    if (cleanPhone.length !== 10) return toast.error("Enter a valid 10-digit mobile number (e.g. 7659018774)");
    if (form.password.length < 6) return toast.error("Password must be at least 6 characters long");
    if (form.password !== form.confirm) return toast.error("Passwords do not match. Please check again.");

    setLoading(true);
    try {
      const email = form.email?.trim() || `${cleanPhone}@customer.jrgchicken.in`;
      const res = await apiClient.auth.register({
        email,
        password: form.password,
        full_name: form.full_name,
        phone: cleanPhone,
      });

      await refetchUser();
      setLoading(false);

      if (res.user?.role === "admin" || res.isFirstUser) {
        toast.success("🎉 Account created! As the first registered user, you are now the Admin!");
        window.location.href = "/admin";
      } else {
        toast.success("Account created successfully — welcome!");
        nav({ to: "/" });
      }
    } catch (err: any) {
      setLoading(false);
      toast.error(err?.message || "Sign up failed. Please try again.");
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <Label>Full Name</Label>
        <Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="John Doe" />
      </div>
      <div>
        <Label>Mobile number</Label>
        <Input
          type="tel"
          inputMode="numeric"
          required
          maxLength={10}
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          placeholder="10-digit mobile number"
        />
      </div>
      <div>
        <Label>
          Email <span className="text-xs text-muted-foreground">(optional)</span>
        </Label>
        <Input
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          placeholder="you@example.com"
        />
      </div>
      <div>
        <Label>Password</Label>
        <PasswordInput
          value={form.password}
          onChange={(e: any) => setForm({ ...form, password: e.target.value })}
          placeholder="At least 6 characters"
        />
      </div>
      <div>
        <Label>Confirm Password</Label>
        <PasswordInput
          value={form.confirm}
          onChange={(e: any) => setForm({ ...form, confirm: e.target.value })}
          placeholder="Re-enter password"
        />
      </div>
      <label className="flex items-start gap-2 text-xs text-muted-foreground">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          I agree to the{" "}
          <Link to="/terms" target="_blank" className="text-primary underline">
            Terms & Conditions
          </Link>
          .
        </span>
      </label>
      <Button type="submit" disabled={loading} className="w-full bg-hero shadow-elegant" size="lg">
        {loading ? "Creating…" : "Create Account"}
      </Button>
    </form>
  );
}
