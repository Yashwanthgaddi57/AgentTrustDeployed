import type { Metadata } from "next";

import { PageHero } from "@/components/marketing/page-hero";
import { Section } from "@/components/marketing/section";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <>
      <PageHero
        eyebrow="Legal"
        title="Privacy Policy"
        description="How AgentTrust handles account, agent, authorization and audit data, in plain language."
      />
      <Section>
        <div className="max-w-3xl space-y-6 text-xs leading-7 text-muted-foreground">
          <div className="rounded-lg border bg-card p-4">
            <p className="font-medium text-foreground">Data controller</p>
            <p className="mt-1">
              The organization operating this deployment is the data controller. AgentTrust stores only the data
              needed to authorize requests, operate budgets and keep the audit trail.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">What is stored</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>Account data: name, email address, hashed password and organization membership.</li>
              <li>Agent data: agent names, owners, credentials as hashes, scopes and status.</li>
              <li>Authorization data: tool requests, parameters (redacted where configured), decisions and reason codes.</li>
              <li>Execution data: status, latency, usage and error summaries.</li>
              <li>Audit data: hash-chained events, actor identity and timestamps.</li>
              <li>Technical logs: request ids, status codes and timing. Secrets and full payloads are not logged.</li>
            </ul>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Why it is stored</h2>
            <p className="mt-2">
              To authenticate users, enforce authorization, operate budgets, present approvals, investigate
              security events and satisfy the operator&apos;s audit obligations. The legal basis is determined by
              the operator, not by this template.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Retention</h2>
            <p className="mt-2">
              Retention is configured per organization (7, 90, 365 days or a custom window). Archive and deletion
              jobs run on the schedule the organization sets.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Sharing</h2>
            <p className="mt-2">
              AgentTrust does not send data to third parties by default. Optional integrations, such as an email
              or chat provider, transmit only what the organization configures. Card data never reaches the
              application.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Your rights</h2>
            <p className="mt-2">
              Contact the operator of this deployment to request access, correction, export or deletion.
              Organization and audit exports are available from the dashboard and the API.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Security</h2>
            <p className="mt-2">
              Passwords are hashed, credentials are stored as hashes, tool secrets are encrypted at rest and
              access is scoped per organization. The Security page describes the threat model in detail.
            </p>
          </div>
          <p className="border-t pt-4 text-[11px]">
            Last updated 12 December 2026.
          </p>
        </div>
      </Section>
    </>
  );
}
