"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

export function CodeBlock({
  code,
  language = "python",
  filename,
  className,
}: {
  code: string;
  language?: string;
  filename?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className={cn("overflow-hidden rounded-sm border border-border bg-white text-slate-800", className)}>
      <div className="flex items-center justify-between border-b border-border bg-slate-50 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-primary/60" />
          <span className="h-2 w-2 rounded-full bg-slate-300" />
          <span className="ml-2 font-mono text-[11px] text-slate-500">{filename ?? language}</span>
        </div>
        <button
          onClick={copy}
          className="flex items-center gap-1 rounded-sm px-1.5 py-1 text-[11px] text-slate-500 transition-colors hover:text-slate-800 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
          aria-label="Copy code"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="scrollbar-thin overflow-x-auto p-4 text-[12.5px] leading-6">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
}
