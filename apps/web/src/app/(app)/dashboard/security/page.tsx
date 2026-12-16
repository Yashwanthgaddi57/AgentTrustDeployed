import type { Metadata } from "next";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Security posture" };

const enforced = [
  ["Default deny", "A request that matches no rule is denied."],
  ["Deny overrides", "A deny rule wins over any allow rule."],
  ["Short-lived credentials", "Agent tokens are signed, scoped and can be revoked."],
  ["Scoped downstream access", "The gateway holds tool credentials. The agent never sees them."],
  ["Tenant isolation", "Every query is scoped to your organization."],
  ["Hash-chained audit", "Each audit event links to the one before it."],
];

const limits = [
  [
    "Bypass outside the gateway",
    "A tool that is still reachable directly, with its own credentials, can be called without a decision. Remove standing credentials and block direct network access.",
  ],
  [
    "Compromised control plane",
    "Someone with access to the database and the signing keys can issue valid agent credentials. Protect the keys and review every administrative change.",
  ],
  [
    "Audit chain limits",
    "The chain shows an edit, but not a full rewrite by an attacker with high access. Publish the latest hash to a separate store for stronger evidence.",
  ],
  [
    "Heuristic detection",
    "Prompt-injection and personal-data detection can miss real cases and can raise false alarms. Treat the results as signals, not as guarantees.",
  ],
  [
    "Shared responsibility",
    "TLS, network policy, secret storage, backups and host hardening belong to your deployment. AgentTrust does not set them for you.",
  ],
];

const checklist = [
  "Rotate every demo credential and secret.",
  "Terminate TLS in front of the control plane and the gateway.",
  "Restrict egress so tools are only reachable through the gateway.",
  "Remove standing downstream credentials from agents.",
  "Keep database backups and test a restore.",
  "Review admin activity in the audit log.",
];

export default function SecurityPosturePage() {
  return (
    <>
      <PageHeader
        title="Security posture"
        description="What AgentTrust enforces for this workspace, and what stays your responsibility. The list is fixed and comes from the code, not from this workspace's settings."
      />

      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/25 bg-amber-500/5 p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <p className="text-[11.5px] leading-6 text-muted-foreground">
            <span className="font-medium text-foreground">Read the limits first.</span> AgentTrust decides on
            every action that passes through the gateway. It cannot protect a tool that is called around the
            gateway, and it does not remove the need for TLS, backups and network rules.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck className="h-4 w-4 text-primary" /> Enforced by the gateway
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {enforced.map(([title, detail]) => (
              <div key={title} className="flex items-start gap-2.5 rounded-md border p-3">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <div>
                  <p className="text-xs font-medium">{title}</p>
                  <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">{detail}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <AlertTriangle className="h-4 w-4 text-amber-500" /> Limits AgentTrust does not remove
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {limits.map(([title, detail]) => (
              <div key={title} className="rounded-md border p-3">
                <p className="text-xs font-medium">{title}</p>
                <p className="mt-1 text-[11px] leading-6 text-muted-foreground">{detail}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Deployment checklist</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1.5 pl-4 text-[11.5px] leading-6 text-muted-foreground">
              {checklist.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
