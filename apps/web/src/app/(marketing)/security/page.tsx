import type { Metadata } from "next";
import { AlertTriangle, CheckCircle2, FileWarning } from "lucide-react";

import { PageHero } from "@/components/marketing/page-hero";
import { Section, SectionHeading } from "@/components/marketing/section";

export const metadata: Metadata = { title: "Security" };

const controls = [
  ["Authentication", "Short-lived RS256 agent credentials; user access tokens; password hashing with Argon2 when available."],
  ["Authorization", "Deterministic policy, default deny, deny-overrides, explicit tool allowlists."],
  ["Tenant isolation", "Every query is scoped by the authenticated organization; foreign ids return 404."],
  ["Approvals", "Digest-bound, single-use tokens; argument changes invalidate approval."],
  ["Budgets", "Transactional reservations in integer minor units; per-request limits."],
  ["Data protection", "Tool credentials encrypted at rest with Fernet; tokens stored as hashes."],
  ["Audit", "Hash-chained events with verification; export in CSV and JSON."],
  ["Network", "SSRF allowlists, DNS checks, no redirects; CORS restricted to the configured origin."],
];

const risks = [
  ["Bypass outside the gateway", "A tool that is still reachable directly, with its own credentials, can be called without a decision. Remove standing credentials and block direct network access, so tools are only reachable through the gateway."],
  ["Compromised control plane", "Someone with access to the database and the signing keys can issue valid agent credentials. Protect the keys and review every administrative change."],
  ["Audit chain limits", "The chain shows an edit, but not a full rewrite by an attacker with high access. Publish the latest hash to a separate store for stronger evidence."],
  ["Heuristic detection", "Prompt-injection and personal-data detection can miss real cases and can raise false alarms. Treat the results as signals, not as guarantees."],
  ["Shared responsibility", "TLS, network policy, secret storage, backups and host hardening belong to your deployment. AgentTrust does not set them for you."],
];

export default function SecurityPage() {
  return (
    <>
      <PageHero
        eyebrow="Security"
        title="What is enforced, what is not, and how to report it."
        description="Security pages are usually marketing. This one is a summary of the threat model in the repository, including the parts AgentTrust does not solve."
      />

      <Section>
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-xs leading-6 text-muted-foreground">
          <p className="flex items-center gap-2 font-medium text-foreground">
            <AlertTriangle className="h-4 w-4 text-amber-500" /> Assurance model
          </p>
          <p className="mt-1.5">
            Core guarantees are covered by automated regression tests that run against the real evaluator and
            gateway. Enterprise deployments can run the same suite against their own configuration before rollout.
          </p>
        </div>
      </Section>

      <Section className="border-y bg-card/30">
        <SectionHeading eyebrow="Controls" title="Built into the product." />
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          {controls.map(([title, detail]) => (
            <div key={title} className="flex items-start gap-2.5 rounded-lg border bg-card p-3.5">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
              <div>
                <p className="text-xs font-medium">{title}</p>
                <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">{detail}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <SectionHeading eyebrow="Residual risk" title="Threats AgentTrust does not eliminate." />
        <div className="mt-6 space-y-2">
          {risks.map(([title, detail]) => (
            <div key={title} className="flex items-start gap-3 rounded-lg border bg-card p-4">
              <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div>
                <p className="text-xs font-medium">{title}</p>
                <p className="mt-1 text-[11px] leading-6 text-muted-foreground">{detail}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

    </>
  );
}
