/** ShellDock mark: a port ring with a copper deck bar. Same shapes as the app icon. */
export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      aria-hidden
      focusable="false"
    >
      <path
        d="M412.8 784.5 A 290 290 0 1 1 611.2 784.5"
        fill="none"
        stroke="currentColor"
        strokeWidth={84}
        strokeLinecap="round"
      />
      <rect x={380} y={748} width={264} height={78} rx={39} style={{ fill: "var(--copper)" }} />
    </svg>
  );
}
