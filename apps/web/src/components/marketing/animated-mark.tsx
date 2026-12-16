import { cn } from "@/lib/utils";

export function AnimatedBrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={cn("h-52 w-52", className)} aria-hidden>
      <defs>
        <linearGradient id="at-hero-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e3c47c" />
          <stop offset="100%" stopColor="#9a742f" />
        </linearGradient>
        <radialGradient id="at-hero-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e3c47c" stopOpacity="0.22" />
          <stop offset="70%" stopColor="#e3c47c" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#e3c47c" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="100" cy="100" r="94" fill="url(#at-hero-glow)" />

      <circle
        cx="100"
        cy="100"
        r="92"
        fill="none"
        stroke="url(#at-hero-grad)"
        strokeWidth="1.5"
        strokeDasharray="4 10"
        strokeLinecap="round"
        opacity="0.7"
      />

      <circle
        cx="100"
        cy="100"
        r="78"
        fill="none"
        stroke="url(#at-hero-grad)"
        strokeWidth="1"
        strokeDasharray="26 16"
        strokeLinecap="round"
        opacity="0.45"
      />

      <g>
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 100 100"
          to="360 100 100"
          dur="4s"
          repeatCount="indefinite"
        />
        <circle cx="100" cy="8" r="3.2" fill="url(#at-hero-grad)" />
      </g>

      <g transform="translate(100 100) scale(4.1) translate(-16 -16)">
        <g>
          <path
            d="M16 2.5 27 7v9.2c0 6.4-4.3 11.5-11 13.3-6.7-1.8-11-6.9-11-13.3V7L16 2.5Z"
            fill="url(#at-hero-grad)"
            opacity="0.16"
          />
          <path
            d="M16 3.9 25.6 7.9v8.3c0 5.5-3.6 9.9-9.6 11.6-6-1.7-9.6-6.1-9.6-11.6V7.9L16 3.9Z"
            stroke="url(#at-hero-grad)"
            strokeWidth="1.4"
            fill="none"
            strokeLinejoin="round"
          />
          <path
            d="M11.6 16.2 14.6 19l5.9-6.2"
            stroke="url(#at-hero-grad)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
      </g>
    </svg>
  );
}
