import Link from "next/link";

import { Brand } from "@/components/brand";

const columns = [
  {
    title: "Product",
    links: [
      { href: "/platform", label: "Platform" },
      { href: "/agent-security", label: "Agent security" },
      { href: "/agent-identity", label: "Agent identity" },
      { href: "/policy-engine", label: "Policy engine" },
      { href: "/ai-gateway", label: "AI gateway" },
    ],
  },
  {
    title: "Developers",
    links: [
      { href: "/developer-sdk", label: "SDKs and CLI" },
      { href: "/integrations", label: "Integrations" },
      { href: "/agent-testing", label: "Agent testing" },
      { href: "/observability", label: "Observability" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact" },
      { href: "/changelog", label: "Changelog" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/security", label: "Security" },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms of service" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card/40">
      <div className="container py-14">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div>
            <Brand />
            <p className="mt-4 max-w-xs text-[12px] leading-6 text-muted-foreground">
              Identity, runtime authorization, approvals and auditability for autonomous AI systems. Trust every
              agent. Control every action.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-sm border border-border px-2.5 py-1 font-mono text-[10.5px] text-muted-foreground">
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-forest" />
              Enterprise-grade agent governance
            </div>
          </div>
          {columns.map((column) => (
            <div key={column.title}>
              <p className="text-[12px] font-medium text-foreground">{column.title}</p>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-[12px] text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-border pt-6 text-[11px] text-muted-foreground sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} AgentTrust</p>
        </div>
      </div>
    </footer>
  );
}
