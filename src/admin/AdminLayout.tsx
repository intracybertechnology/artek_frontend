import { type ReactNode, useEffect, useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { LayoutListIcon, PackageIcon, QuoteIcon, LogOutIcon, FileText, ListTreeIcon, MenuIcon, XIcon } from "lucide-react";
import { AuthProvider, useAuth } from "./lib/auth";
import type { AdminRole } from "./lib/types";
import { cn } from "./lib/utils";
import { Button } from "./components/ui/button";

// ── Route guards ─────────────────────────────────────────────────────────

/** Redirects to /admin/login until auth check settles. */
export function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/admin/login" replace />;
  return <>{children}</>;
}

/** Redirects already-authenticated users to their home. */
export function PublicOnly({ children }: { children: ReactNode }) {
  const { user, loading, role } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to={roleHome(role)} replace />;
  return <>{children}</>;
}

/**
 * Restricts a route to specific roles.
 * Wrong role is sent to their own home; unauthenticated to login.
 */
export function RoleGuard({
  allow,
  children,
}: {
  allow: AdminRole[];
  children: ReactNode;
}) {
  const { user, loading, role } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/admin/login" replace />;
  if (!role || !allow.includes(role)) return <Navigate to={roleHome(role)} replace />;
  return <>{children}</>;
}

// ── Helpers ───────────────────────────────────────────────────────────────

function roleHome(role: AdminRole | null): string {
  return role === "super_admin" ? "/admin/quotes" : "/admin/products";
}

function Spinner() {
  return (
    <div className="grid min-h-dvh place-items-center text-sm text-muted-foreground">
      Loading…
    </div>
  );
}

// ── Sidebar ───────────────────────────────────────────────────────────────

const NAV: { label: string; to: string; icon: ReactNode; roles: AdminRole[] }[] = [
  {
    label: "Quotes",
    to: "/admin/quotes",
    icon: <LayoutListIcon className="size-4" />,
    roles: ["super_admin", "admin"],
  },
  {
    label: "Products",
    to: "/admin/products",
    icon: <PackageIcon className="size-4" />,
    roles: ["super_admin", "admin"],
  },
  {
    label: "Categories",
    to: "/admin/categories",
    icon: <ListTreeIcon className="size-4" />,
    roles: ["super_admin"],
  },
  {
    label: "Testimonials",
    to: "/admin/testimonials",
    icon: <QuoteIcon className="size-4" />,
    roles: ["super_admin", "admin"],
  },
  {
    label: "Insights",
    to: "/admin/insights",
    icon: <FileText className="size-4" />,
    roles: ["super_admin", "admin"],
  },
];
/** Sidebar body — shared by the desktop rail and the mobile drawer. */
function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, role, logout } = useAuth();
  const { pathname } = useLocation();

  const links = NAV.filter((n) => role && n.roles.includes(role));

  return (
    <>
      <div className="border-b px-5 py-4">
        <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">
          ARTEK Computers
        </p>
        <p className="mt-0.5 text-sm font-semibold">Admin</p>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 space-y-0.5 p-3">
        {links.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-3 py-2 max-lg:py-3 text-sm font-medium transition-colors",
              pathname.startsWith(n.to)
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
            )}
          >
            {n.icon}
            {n.label}
          </Link>
        ))}
      </nav>

      <div className="border-t px-4 py-4 space-y-1">
        <p className="text-xs font-medium truncate">{user?.name}</p>
        <p className="text-[11px] text-muted-foreground capitalize">{user?.role?.replace("_", " ")}</p>
        <Button
          variant="outline"
          size="sm"
          className="mt-2 w-full justify-start gap-2"
          onClick={() => {
            onNavigate?.();
            void logout();
          }}
        >
          <LogOutIcon className="size-3.5" />
          Sign out
        </Button>
      </div>
    </>
  );
}

function AdminSidebar() {
  return (
    <aside className="hidden w-56 shrink-0 flex-col border-r bg-card lg:flex">
      <SidebarContent />
    </aside>
  );
}

/**
 * Mobile drawer (< lg): same links and sign-out button as the sidebar.
 * Escape / outside tap are handled by Radix Dialog; navigating closes it.
 */
function AdminMobileNav({ onClose }: { onClose: () => void }) {
  return (
    <>
      {/* Tailwind has no animation plugin here, so the slide keyframes ship with the component. */}
      <style>{`
        @keyframes admin-drawer-in { from { transform: translateX(-100%); } }
        @keyframes admin-drawer-out { to { transform: translateX(-100%); } }
        @keyframes admin-overlay-in { from { opacity: 0; } }
        @keyframes admin-overlay-out { to { opacity: 0; } }
      `}</style>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/30 lg:hidden data-[state=open]:animate-[admin-overlay-in_0.2s_ease-out] data-[state=closed]:animate-[admin-overlay-out_0.15s_ease-in]" />
        <DialogPrimitive.Content
          className="admin-portal fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] outline-none lg:hidden data-[state=open]:animate-[admin-drawer-in_0.2s_ease-out] data-[state=closed]:animate-[admin-drawer-out_0.15s_ease-in]"
          aria-describedby={undefined}
        >
          <div className="flex h-full flex-col border-r bg-card shadow-xl">
            <DialogPrimitive.Title className="sr-only">Admin navigation</DialogPrimitive.Title>
            <SidebarContent onNavigate={onClose} />
            <DialogPrimitive.Close
              className="absolute top-3 right-3 grid size-11 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2"
              aria-label="Close menu"
            >
              <XIcon className="size-4" />
            </DialogPrimitive.Close>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </>
  );
}

// ── Shell (authenticated pages only) ─────────────────────────────────────

function AdminShell() {
  const { user, loading } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the drawer if the viewport grows into desktop territory.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const close = (e: MediaQueryListEvent) => e.matches && setMenuOpen(false);
    mq.addEventListener("change", close);
    return () => mq.removeEventListener("change", close);
  }, []);

  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/admin/login" replace />;
  return (
    <DialogPrimitive.Root open={menuOpen} onOpenChange={setMenuOpen}>
      <div className="flex min-h-dvh flex-col lg:flex-row">
        <header className="flex items-center justify-between gap-3 border-b bg-card px-4 py-2 lg:hidden">
          <div className="min-w-0">
            <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">
              ARTEK Computers
            </p>
            <p className="truncate text-sm font-semibold">{user.name}</p>
          </div>
          <DialogPrimitive.Trigger asChild>
            <Button variant="outline" size="icon" aria-label="Open menu">
              <MenuIcon />
            </Button>
          </DialogPrimitive.Trigger>
        </header>
        <AdminSidebar />
        <main className={cn("min-w-0 flex-1", menuOpen ? "overflow-hidden" : "overflow-auto")}>
          <Outlet />
        </main>
      </div>
      <AdminMobileNav onClose={() => setMenuOpen(false)} />
    </DialogPrimitive.Root>
  );
}

// ── Root layout (wraps everything under /admin) ───────────────────────────

/** Section label for the browser tab title, keyed by route prefix. */
const PAGE_TITLES: { prefix: string; label: string }[] = [
  { prefix: "/admin/quotes", label: "Quotes" },
  { prefix: "/admin/products", label: "Products" },
  { prefix: "/admin/categories", label: "Categories" },
  { prefix: "/admin/testimonials", label: "Testimonials" },
  { prefix: "/admin/insights", label: "Insights" },
];

export function AdminLayout() {
  const { pathname } = useLocation();

  useEffect(() => {
    // The sign-in page owns its own title (see LoginPage).
    if (!pathname.startsWith("/admin/login")) {
      const section = PAGE_TITLES.find((t) => pathname.startsWith(t.prefix));
      document.title = section
        ? `${section.label} | Admin | ARTEK Computers`
        : "Admin | ARTEK Computers";
    }

    // Admin routes must never be indexed. The static shell served for /admin/*
    // already carries a robots meta (scripts/prerender.mjs); update it so the
    // client-side app also advertises noindex,nofollow, and remove it on
    // unmount so public pages are unaffected.
    const existing = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const meta = existing ?? document.createElement("meta");
    if (!existing) {
      meta.name = "robots";
      document.head.appendChild(meta);
    }
    meta.content = "noindex, nofollow";
    return () => meta.remove();
  }, [pathname]);

  return (
    <div className="admin-portal admin-root min-h-dvh bg-background text-foreground">
      <AuthProvider>
        <Outlet />
      </AuthProvider>
    </div>
  );
}

export { AdminShell };
