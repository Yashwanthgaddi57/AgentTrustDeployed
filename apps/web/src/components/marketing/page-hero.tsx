import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PageHero({
  eyebrow,
  title,
  description,
  primary,
  secondary,
  children,
  className,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  primary?: { label: string; href: string };
  secondary?: { label: string; href: string };
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden border-b border-border", className)}>
      <div className="pointer-events-none absolute inset-0 inspection-grid opacity-50" />
      <div className="pointer-events-none absolute inset-y-10 left-0 w-px gate-rule opacity-50" />
      <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brass/10 blur-3xl" />
      <div className="container relative py-16 sm:py-24">
        <div className="max-w-3xl">
          {eyebrow ? (
            <div className="mb-5 flex items-center gap-3 text-[12px] text-muted-foreground">
              <span className="h-px w-8 bg-brass/70" aria-hidden />
              {eyebrow}
            </div>
          ) : null}
          <h1 className="text-balance text-4xl leading-[1.06] sm:text-6xl">{title}</h1>
          <p className="mt-5 max-w-2xl text-[13.5px] leading-7 text-muted-foreground sm:text-[15px]">
            {description}
          </p>
          {primary || secondary ? (
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {primary ? (
                <Button asChild size="lg">
                  <Link href={primary.href}>{primary.label}</Link>
                </Button>
              ) : null}
              {secondary ? (
                <Button asChild size="lg" variant="outline">
                  <Link href={secondary.href}>
                    {secondary.label}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        {children}
      </div>
    </div>
  );
}
