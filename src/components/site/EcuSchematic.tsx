import { cn } from "@/lib/utils";

/**
 * Original line-art ECU schematic used as the fallback visual for products
 * without an uploaded image. Drawn in currentColor so it adapts to any panel.
 */
export function EcuSchematic({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 220"
      fill="none"
      aria-hidden="true"
      className={cn("size-full", className)}
    >
      <g stroke="currentColor" strokeOpacity="0.18" strokeWidth="1">
        <path d="M0 55h320M0 110h320M0 165h320M80 0v220M160 0v220M240 0v220" />
      </g>
      <rect x="64" y="40" width="192" height="140" stroke="currentColor" strokeWidth="2" />
      <rect x="92" y="64" width="64" height="64" stroke="currentColor" strokeWidth="1.5" />
      <rect x="106" y="78" width="36" height="36" fill="var(--color-primary)" />
      <g stroke="currentColor" strokeWidth="1.5" strokeLinecap="square">
        <path d="M64 70H40M64 90H40M64 110H40M64 130H40M64 150H40" />
        <path d="M256 70h24M256 90h24M256 110h24M256 130h24M256 150h24" />
        <path d="M92 40V18M120 40V18M148 40V18M176 40V18M204 40V18M232 40V18" />
        <path d="M92 180v22M120 180v22M148 180v22M176 180v22M204 180v22M232 180v22" />
      </g>
      <g stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.2">
        <path d="M180 84h14v-12h18M180 96h22v12h12M180 108h10v16h22" />
        <circle cx="212" cy="72" r="2.5" fill="currentColor" />
        <circle cx="214" cy="108" r="2.5" fill="currentColor" />
        <circle cx="212" cy="124" r="2.5" fill="currentColor" />
        <circle cx="180" cy="70" r="2" fill="currentColor" />
        <circle cx="196" cy="70" r="2" fill="currentColor" />
      </g>
      <g fontFamily="var(--font-mono)" fontSize="12" fill="currentColor" fillOpacity="0.6">
        <text x="70" y="196">
          ECU // 32-BIT
        </text>
        <text x="222" y="34">
          PIN-OUT
        </text>
      </g>
    </svg>
  );
}
