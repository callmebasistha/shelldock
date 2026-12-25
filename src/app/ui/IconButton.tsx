import type { LucideIcon } from "lucide-react";

type Props = {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  variant?: "ghost" | "plain" | "danger";
  disabled?: boolean;
  className?: string;
};

/** Icon-only button. The label becomes the tooltip and the accessible name. */
export function IconButton({ icon: Icon, label, onClick, variant = "ghost", disabled, className }: Props) {
  return (
    <button
      type="button"
      className={["btn icon", variant === "plain" ? "" : variant, className].filter(Boolean).join(" ")}
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon size={14} strokeWidth={1.8} aria-hidden />
    </button>
  );
}
