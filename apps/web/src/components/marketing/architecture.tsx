import { ArrowDown, CheckCircle2, KeyRound, Layers, Lock, ScrollText, ShieldAlert, Wallet } from "lucide-react";

const checks = [
  { icon: KeyRound, label: "Authenticate agent", detail: "RS256 credential · issuer and audience · revocation" },
  { icon: Layers, label: "Resolve tool", detail: "Project registry · explicit tool allowlist" },
  { icon: ShieldAlert, label: "Evaluate policy", detail: "Deterministic rules · deny overrides · default deny" },
  { icon: Lock, label: "Security controls", detail: "Secrets, PII, SSRF, cross-tenant, injection signals" },
  { icon: Wallet, label: "Budget check", detail: "Transactional reservation · per-request limits" },
  { icon: ScrollText, label: "Record and return", detail: "Hash-chained audit event · structured decision" },
];

export function ArchitectureDiagram() {
  return (
    <div className="overflow-hidden rounded-sm border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-5 py-3">
        <p className="font-mono text-[10.5px] text-muted-foreground">request path · gateway</p>
        <p className="font-mono text-[10px] text-brass">deterministic · fail-closed</p>
      </div>
      <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[0.8fr_auto_1.35fr_auto_1fr] lg:items-center">
        <div className="border-l-2 border-brass/60 pl-4">
          <p className="font-mono text-[10px] text-muted-foreground">caller</p>
          <p className="display mt-1 text-xl">AI agent</p>
          <p className="mt-2 text-[11.5px] leading-5 text-muted-foreground">
            Holds only a short-lived AgentTrust credential. No downstream API keys.
          </p>
        </div>

        <div className="hidden justify-center text-muted-foreground lg:flex">
          <ArrowDown className="h-4 w-4 -rotate-90" />
        </div>

        <div className="rounded-sm border border-brass/25 bg-background/60 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-medium">AgentTrust gateway</p>
            <span className="font-mono text-[10px] text-brass">enforce</span>
          </div>
          <div className="mt-3 divide-y divide-border/70">
            {checks.map((check) => (
              <div key={check.label} className="flex items-start gap-2.5 py-2 first:pt-0 last:pb-0">
                <check.icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brass" />
                <div>
                  <p className="text-[11.5px] font-medium">{check.label}</p>
                  <p className="text-[10.5px] text-muted-foreground">{check.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="hidden justify-center text-muted-foreground lg:flex">
          <ArrowDown className="h-4 w-4 -rotate-90" />
        </div>

        <div className="divide-y divide-border">
          <div className="pb-3">
            <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-forest">
              <CheckCircle2 className="h-3.5 w-3.5" /> ALLOW
            </p>
            <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
              Executes with scoped downstream credentials.
            </p>
          </div>
          <div className="py-3">
            <p className="text-[11.5px] font-medium text-warning">REQUIRE_APPROVAL</p>
            <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
              Nothing executes. A person approves the exact digest.
            </p>
          </div>
          <div className="pt-3">
            <p className="text-[11.5px] font-medium text-destructive">DENY</p>
            <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
              The tool is never invoked. The decision is audited.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
