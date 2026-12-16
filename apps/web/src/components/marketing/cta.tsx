export function FinalCta() {
  return (
    <section className="border-t border-border">
      <div className="container py-20 sm:py-28">
        <div className="relative overflow-hidden rounded-sm border border-border bg-card px-6 py-14 sm:px-14">
          <div className="pointer-events-none absolute inset-0 inspection-grid opacity-40" />
          <div className="pointer-events-none absolute inset-y-0 left-0 w-px gate-rule opacity-60" />
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brass/10 blur-3xl" />
          <div className="relative max-w-2xl">
            <p className="font-mono text-[11px] text-brass">Start here</p>
            <h2 className="mt-4 text-balance text-3xl leading-[1.1] sm:text-[2.75rem]">
              Check the action before it runs.
            </h2>
            <p className="mt-5 max-w-xl text-[13.5px] leading-7 text-muted-foreground">
              Add an agent, give it a short-lived token and publish a policy that denies by default. Then watch the
              gateway refuse every call you did not allow. Each decision is written down.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
