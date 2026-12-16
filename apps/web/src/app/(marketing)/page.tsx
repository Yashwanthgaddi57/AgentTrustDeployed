import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Boxes,
  Building2,
  Check,
  ClipboardCheck,
  Cloud,
  Code2,
  FileKey2,
  Fingerprint,
  KeyRound,
  Layers,
  Lock,
  Network,
  ScrollText,
  ServerCog,
  Shield,
  ShieldAlert,
  ShieldCheck,
  TestTube2,
  Wallet,
} from "lucide-react";

import { AnimatedBrandMark } from "@/components/marketing/animated-mark";
import { ArchitectureDiagram } from "@/components/marketing/architecture";
import { FinalCta } from "@/components/marketing/cta";
import { Faq } from "@/components/marketing/faq";
import { SecurityPlayground } from "@/components/marketing/playground";
import { Section, SectionHeading } from "@/components/marketing/section";
import { Button } from "@/components/ui/button";

const verdicts = [
  {
    decision: "ALLOW",
    dot: "bg-forest",
    detail:
      "The request matched a policy that permits it. The gateway runs the tool with scoped credentials it holds, and writes the event.",
    meta: "executed · audited",
  },
  {
    decision: "REQUIRE APPROVAL",
    dot: "bg-warning",
    detail:
      "Nothing runs. A person reviews the exact agent, tool, arguments and policy version. Approval is a single-use token bound to that digest.",
    meta: "held · digest-bound",
  },
  {
    decision: "DENY",
    dot: "bg-destructive",
    detail:
      "The protected tool is never invoked. Deny always overrides allow, and an unmatched request is denied by default.",
    meta: "blocked · audited",
  },
];

const steps = [
  {
    title: "Authenticate the agent",
    detail: "A short-lived RS256 credential is checked for issuer, audience and revocation.",
  },
  {
    title: "Resolve the tool",
    detail: "The registry confirms the tool is registered, assigned and has valid parameters.",
  },
  {
    title: "Decide",
    detail: "A deterministic evaluator applies the policy bundle. Deny overrides allow; no match means deny.",
  },
  {
    title: "Record, then run",
    detail: "On allow, the gateway executes with downstream credentials the agent never sees. Every outcome is audited.",
  },
];

const risks = [
  {
    title: "Unbounded data access",
    detail: "An agent with a database credential can read or delete anything that credential can see.",
  },
  {
    title: "Irreversible external actions",
    detail: "Emails, payments and API writes cannot be un-sent once a model decides to act.",
  },
  {
    title: "Multi-step compounding",
    detail: "Each step looks reasonable; the chain is not. Reconstructing intent needs an audit trail.",
  },
  {
    title: "Prompt injection",
    detail: "Tool output can carry instructions. Model behavior is not a security boundary.",
  },
  {
    title: "Cross-tenant leakage",
    detail: "One mis-scoped query can expose another organization's records to an agent.",
  },
  {
    title: "Uncontrolled spending",
    detail: "Concurrent tool calls can exceed a budget unless reservations are transactional.",
  },
];

const modules = [
  { icon: Network, name: "AgentGateway", detail: "Runtime enforcement before execution" },
  { icon: Fingerprint, name: "AgentIdentity", detail: "Machine identity and short-lived credentials" },
  { icon: Layers, name: "AgentPolicy", detail: "Deterministic contextual authorization" },
  { icon: ShieldAlert, name: "AgentFirewall", detail: "Secrets, PII, SSRF and injection signals" },
  { icon: ClipboardCheck, name: "AgentApproval", detail: "Human review bound to the request digest" },
  { icon: ScrollText, name: "AgentLedger", detail: "Hash-chained, exportable audit trail" },
  { icon: TestTube2, name: "AgentTest", detail: "Security regression suites" },
  { icon: Activity, name: "AgentObserve", detail: "Metrics, latency and trace exploration" },
  { icon: Wallet, name: "AgentBudget", detail: "Transactional spending authorization" },
  { icon: Boxes, name: "AgentRegistry", detail: "Tool and capability registry" },
  { icon: Code2, name: "AgentSDK", detail: "Python, TypeScript and MCP adapters" },
  { icon: Cloud, name: "AgentCloud", detail: "Managed control plane and gateway" },
];

const controls = [
  { icon: Shield, title: "Default deny", detail: "No matching rule means deny. An empty policy denies everything." },
  { icon: Lock, title: "Deny overrides", detail: "A matching deny rule wins over any allow rule, regardless of priority." },
  { icon: KeyRound, title: "Short-lived credentials", detail: "Agent credentials are RS256 tokens with issuer, audience and revocation checks." },
  { icon: ServerCog, title: "Scoped downstream access", detail: "Tools are proxied with credentials held by the gateway, never by the agent." },
  { icon: Building2, title: "Tenant isolation", detail: "Every query is scoped by authenticated membership; foreign ids are rejected." },
  { icon: ScrollText, title: "Hash-chained audit", detail: "Each event links to the previous one. Verification recomputes the chain." },
];

const frameworks = ["OpenAI", "LangGraph", "Model Context Protocol", "Python", "TypeScript", "Generic tool calling"];

export default function HomePage() {
  return (
    <>
      {/* Hero: the inspection gate */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="pointer-events-none absolute inset-0 inspection-grid opacity-35" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_at_72%_-20%,hsl(var(--brass)/0.18),transparent_62%)]" />
        <div className="pointer-events-none absolute inset-y-0 left-[6%] hidden w-px gate-rule opacity-60 lg:block" />

        <div className="container relative py-16 sm:py-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-forest" />
                Authorization for what agents do
              </p>
              <h1 className="mt-6 text-[2.4rem] leading-[1.05] sm:text-[3rem] lg:text-[3.15rem]">
                Your agents act.
                <br />
                You decide what may run.
              </h1>
              <p className="mt-6 max-w-lg text-[14px] leading-7 text-muted-foreground">
                AgentTrust stands between your agents and the systems they use. Every call needs a decision first:
                allow, deny, or a person must approve it. The answer is recorded, so you can replay it later.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button asChild size="lg" variant="outline">
                  <Link href="/platform">
                    See how it works
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
              <div className="mt-9 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[10.5px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3 w-3 text-forest" /> Same answer every time
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3 w-3 text-forest" /> Works with your stack
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3 w-3 text-forest" /> One Docker command
                </span>
              </div>
            </div>

            <div className="flex min-w-0 items-center justify-center py-4">
              <AnimatedBrandMark />
            </div>
          </div>

          <div className="mt-16 grid gap-4 border-t border-border pt-6 text-[11.5px] text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: ShieldCheck, label: "Deterministic decisions" },
              { icon: FileKey2, label: "RS256 agent identity" },
              { icon: ClipboardCheck, label: "Single-use approvals" },
              { icon: ScrollText, label: "Hash-chained audit" },
            ].map((item) => (
              <span key={item.label} className="inline-flex items-center gap-2">
                <item.icon className="h-3.5 w-3.5 text-brass" />
                {item.label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Three verdicts */}
      <section className="border-b border-border bg-card/30">
        <div className="container py-14 sm:py-16">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <h2 className="text-2xl sm:text-[2rem]">Each call gets one of three answers.</h2>
            <p className="max-w-sm text-[12px] leading-6 text-muted-foreground">
              One evaluator answers every protected call. It also records the rule that decided.
            </p>
          </div>
          <div className="mt-9 grid divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
            {verdicts.map((verdict) => (
              <div key={verdict.decision} className="py-6 md:px-7 md:py-0 md:first:pl-0 md:last:pr-0">
                <p className="flex items-center gap-2.5">
                  <span className={`h-2 w-2 rounded-full ${verdict.dot}`} />
                  <span className="display text-[1.7rem] leading-none">{verdict.decision}</span>
                </p>
                <p className="mt-3 text-[13px] leading-6 text-muted-foreground">{verdict.detail}</p>
                <p className="mt-3 font-mono text-[10px] text-muted-foreground/80">{verdict.meta}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Enforcement path */}
      <Section>
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeading
            eyebrow="The enforcement path"
            title="Four checks. Always in this order."
            description="The gateway times the decision apart from the tool call. If the engine cannot decide, the tool does not run."
          />
          <ol className="grid gap-6 sm:grid-cols-2">
            {steps.map((step, index) => (
              <li key={step.title} className="border-t border-border pt-4">
                <span className="font-mono text-[10.5px] text-brass">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <p className="display mt-2 text-lg leading-tight">{step.title}</p>
                <p className="mt-2 text-[13px] leading-6 text-muted-foreground">{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="mt-12">
          <ArchitectureDiagram />
        </div>
      </Section>

      {/* Playground */}
      <Section className="border-y border-border bg-card/30" id="playground">
        <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            eyebrow="Try the evaluator"
            title="Try the decision engine."
            description="This calls the same evaluator the gateway uses, with the agents, tools and policies in your workspace. It executes nothing."
          />
          <span className="font-mono text-[10.5px] text-muted-foreground">no invented results</span>
        </div>
        <SecurityPlayground />
      </Section>

      {/* Why */}
      <Section>
        <SectionHeading
          eyebrow="Why it exists"
          title="Knowing who calls is not enough. You must know what it is about to do."
          description="Agents now hold real power: they send mail, move money and change records. The missing control is a check at the moment of action, with a decision you can replay."
        />
        <div className="mt-9 grid gap-x-10 gap-y-0 sm:grid-cols-2">
          {risks.map((risk) => (
            <div key={risk.title} className="border-t border-border py-5">
              <p className="text-[13px] font-medium">{risk.title}</p>
              <p className="mt-1.5 max-w-md text-[13px] leading-6 text-muted-foreground">{risk.detail}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Modules */}
      <Section className="border-y border-border bg-card/30" id="capabilities">
        <SectionHeading
          eyebrow="The platform"
          title="Twelve parts, one control plane."
          description="These are parts of one program, not twelve servers. The core runs as a single service. The gateway deploys on its own."
        />
        <div className="mt-9 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((module) => (
            <div key={module.name} className="flex items-start gap-3 border-t border-border py-4">
              <module.icon className="mt-0.5 h-4 w-4 shrink-0 text-brass" />
              <div>
                <p className="text-[13px] font-medium">{module.name}</p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">{module.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* Developers */}
      <Section id="developers">
        <div className="max-w-3xl">
          <div className="min-w-0">
            <SectionHeading
              eyebrow="Developer experience"
              title="Three lines to send a tool call through the gateway."
              description="The SDK only talks to the gateway. It cannot run a tool by itself, and it never sees the tool credentials."
            />
            <ul className="mt-8 border-t border-border">
              {[
                "Typed decisions: ALLOW, DENY, REQUIRE_APPROVAL",
                "Safe retries only with an idempotency key",
                "Single-use approval tokens bound to the request digest",
                "Adapters for OpenAI tool calling, LangGraph and MCP",
                "CLI with JSON output for CI pipelines",
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 border-b border-border/70 py-3.5 text-[13px] leading-6 text-muted-foreground"
                >
                  <BadgeCheck className="mt-1 h-3.5 w-3.5 shrink-0 text-forest" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/developer-sdk">SDK reference</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="#playground">
                  Try the evaluator <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>

        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12px] text-muted-foreground">Keep your agent runtime. The adapter stays small.</p>
          <div className="flex flex-wrap gap-2">
            {frameworks.map((framework) => (
              <span
                key={framework}
                className="rounded-sm border border-border bg-card/50 px-2.5 py-1 font-mono text-[10.5px] text-muted-foreground"
              >
                {framework}
              </span>
            ))}
          </div>
        </div>
      </Section>

      {/* Security */}
      <Section className="border-y border-border bg-card/30" id="security">
        <SectionHeading
          eyebrow="Security architecture"
          title="What this build actually enforces."
          description="Each item below is a property of the running code, and a test checks it."
        />
        <div className="mt-9 grid gap-x-10 sm:grid-cols-2">
          {controls.map((control) => (
            <div key={control.title} className="flex items-start gap-3 border-t border-border py-5">
              <control.icon className="mt-0.5 h-4 w-4 shrink-0 text-brass" />
              <div>
                <p className="text-[13.5px] font-medium">{control.title}</p>
                <p className="mt-1.5 max-w-md text-[13px] leading-6 text-muted-foreground">{control.detail}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-8 border-l-2 border-brass/70 bg-card/60 py-3 pl-4 pr-4 text-[12.5px] leading-6 text-muted-foreground">
          <span className="font-medium text-foreground">Trust boundary:</span> AgentTrust governs every action
          that passes through the gateway. Keep downstream systems reachable through the gateway only, and the
          decision path holds for all protected tools.
        </div>
      </Section>

      {/* FAQ */}
      <Section className="border-b border-border bg-card/30" id="faq">
        <SectionHeading eyebrow="Questions" title="Short answers." />
        <div className="mt-7">
          <Faq />
        </div>
      </Section>

      <FinalCta />
    </>
  );
}
