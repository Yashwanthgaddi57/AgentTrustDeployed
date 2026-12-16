import { cn } from "@/lib/utils";

export function Section({
  children,
  className,
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn("py-16 sm:py-24", className)}>
      <div className="container">{children}</div>
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
}) {
  return (
    <div className={cn("max-w-3xl", align === "center" && "mx-auto text-center")}>
      {eyebrow ? (
        <div
          className={cn(
            "mb-4 flex items-center gap-3 text-[12px] text-muted-foreground",
            align === "center" && "justify-center",
          )}
        >
          <span className="h-px w-8 bg-brass/70" aria-hidden />
          {eyebrow}
        </div>
      ) : null}
      <h2 className="text-balance text-3xl leading-[1.12] sm:text-[2.6rem]">{title}</h2>
      {description ? (
        <p className="mt-4 max-w-2xl text-[14px] leading-7 text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}

export function FeatureCard({
  icon,
  title,
  description,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  className?: string;
}) {
  return (
    <div className={cn("group rounded-sm border border-border/80 bg-card/60 p-5", className)}>
      {icon ? (
        <div className="mb-4 flex h-8 w-8 items-center justify-center rounded-sm border border-brass/30 text-brass">
          {icon}
        </div>
      ) : null}
      <h3 className="text-[13px] font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 text-[12px] leading-6 text-muted-foreground">{description}</p>
    </div>
  );
}

export function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="border-t border-border pt-4">
      <p className="display text-3xl leading-none">{value}</p>
      <p className="mt-2 text-[12px] text-muted-foreground">{label}</p>
    </div>
  );
}
