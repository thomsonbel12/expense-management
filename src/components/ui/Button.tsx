import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent/90",
  secondary: "border border-rule-strong text-ink hover:border-ink",
  ghost: "text-accent-text underline decoration-1 underline-offset-4 hover:decoration-2",
  danger: "border border-accent text-accent-text hover:bg-accent-wash",
};

/**
 * Action button: 48px tall, a 2px corner, a mono label. Primary is the one vermilion fill on a screen;
 * secondary is a hairline box; danger is the same box in vermilion.
 */
export default function Button({
  variant = "primary",
  fullWidth = false,
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  fullWidth?: boolean;
}) {
  return (
    <button
      type={type}
      className={`press inline-flex min-h-12 items-center justify-center gap-2 rounded-tag px-5 font-mono text-[0.875rem] font-medium tracking-[-0.01em] disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT[variant]} ${fullWidth ? "w-full" : ""} ${className}`.trim()}
      {...props}
    />
  );
}
