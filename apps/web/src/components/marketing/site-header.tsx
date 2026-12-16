"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu } from "lucide-react";
import { useState } from "react";

import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const platformLinks = [
  { href: "/platform", label: "Platform overview", description: "All twelve product modules" },
  { href: "/agent-security", label: "Agent security", description: "Runtime controls for agent actions" },
  { href: "/agent-identity", label: "Agent identity", description: "Short-lived machine credentials" },
  { href: "/policy-engine", label: "Policy engine", description: "Deterministic, default-deny decisions" },
  { href: "/ai-gateway", label: "AI gateway", description: "The enforcement boundary" },
  { href: "/agent-testing", label: "Agent testing", description: "Security regression suites" },
  { href: "/observability", label: "Observability", description: "Decisions, latency and traces" },
];

const navLinks = [
  { href: "/security", label: "Security" },
  { href: "/integrations", label: "Integrations" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/85 backdrop-blur">
      <div className="container flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Brand />
          <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Primary navigation">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-1 rounded-sm px-3 py-2 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
                  Platform <ChevronDown className="h-3 w-3" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-80">
                <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">
                  Product modules
                </DropdownMenuLabel>
                {platformLinks.map((link) => (
                  <DropdownMenuItem key={link.href} asChild>
                    <Link href={link.href} className="flex flex-col items-start gap-0.5 py-2">
                      <span className="text-[13px] font-medium">{link.label}</span>
                      <span className="text-[11px] text-muted-foreground">{link.description}</span>
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "rounded-sm px-3 py-2 text-[13px] text-muted-foreground transition-colors hover:text-foreground",
                  pathname === link.href && "text-foreground",
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/login">Sign in</Link>
          </Button>
          <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
                <Menu className="h-4 w-4" />
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-sm">
              <DialogHeader>
                <DialogTitle>Navigate</DialogTitle>
              </DialogHeader>
              <div className="space-y-1">
                {navLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-sm px-2 py-2 text-sm hover:bg-accent"
                  >
                    {link.label}
                  </Link>
                ))}
                <div className="pt-3">
                  <Button asChild variant="outline" className="w-full" onClick={() => setMobileOpen(false)}>
                    <Link href="/login">Sign in</Link>
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </header>
  );
}
