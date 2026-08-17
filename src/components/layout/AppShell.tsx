import { useState, useEffect, type ReactNode } from "react";
import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { Menu, Sparkles, LogOut, User } from "lucide-react";

import { navGroups } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { clearDemoMode, useDemoMode } from "@/lib/demo-mode";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { toast } from "sonner";

function BrandMark({ className }: { className?: string }) {
  return (
    <Link to="/dashboard" className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"
      >
        <Sparkles className="size-4.5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-display text-base font-semibold leading-tight">
          CashTwin
        </span>
        <span className="block truncate text-xs text-muted-foreground">Cash-flow digital twin</span>
      </span>
    </Link>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav aria-label="Primary" className="flex flex-col gap-6">
      {navGroups.map((group) => (
        <div key={group.title}>
          <p className="px-3 pb-2 text-[0.6875rem] font-semibold uppercase tracking-widest text-muted-foreground">
            {group.title}
          </p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = pathname === item.to;
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      active
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                    )}
                  >
                    <item.icon
                      className={cn("size-4 shrink-0", active && "text-primary")}
                      aria-hidden
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function UserMenu() {
  const navigate = useNavigate();
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user?.email ?? null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    clearDemoMode();
    if (error) {
      toast.error(error.message);
      return;
    }
    navigate({ to: "/auth" });
  };

  return (
    <div className="flex items-center gap-2">
      <DemoBadge />
      <span className="hidden max-w-[12rem] truncate text-xs text-muted-foreground sm:inline">
        <User className="mr-1 inline size-3" />
        {email ?? "Guest"}
      </span>
      <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out" title="Sign out">
        <LogOut className="size-4" />
      </Button>
    </div>
  );
}

function DemoBadge() {
  const { demoMode } = useDemoMode();
  if (!demoMode) return null;
  return (
    <Badge variant="secondary" className="shrink-0" title="Sample data — your real business is untouched">
      Demo business
    </Badge>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar px-4 py-5 lg:flex">
        <BrandMark className="px-1" />
        <div className="mt-8 flex-1 overflow-y-auto">
          <NavList />
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <Badge variant="secondary" className="mb-2">
            Prototype
          </Badge>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Planning tool only. CashTwin does not make lending or credit decisions.
          </p>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur">
          <div className="mx-auto grid max-w-[1400px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <Sheet open={open} onOpenChange={setOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
                    <Menu className="size-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-[17rem] p-0">
                  <SheetHeader className="border-b border-border px-4 py-4">
                    <SheetTitle className="text-left">
                      <BrandMark />
                    </SheetTitle>
                  </SheetHeader>
                  <div className="overflow-y-auto px-4 py-5">
                    <NavList onNavigate={() => setOpen(false)} />
                  </div>
                </SheetContent>
              </Sheet>
              <div className="min-w-0 lg:hidden">
                <BrandMark />
              </div>
              <p className="hidden min-w-0 truncate text-sm text-muted-foreground lg:block">
                Business workspace · Consent-based data
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle />
              <Button size="sm" className="hidden sm:inline-flex" asChild>
                <Link to="/financial-data">Financial Data</Link>
              </Button>
              <UserMenu />
            </div>
          </div>
        </header>

        <main id="main" className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
