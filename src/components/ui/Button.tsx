import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "accent-fill accent-glow text-on-tim hover:brightness-110",
  secondary: "border border-tim-text bg-field text-tim-text hover:bg-tim-soft",
  ghost: "text-tim-text hover:bg-tim-soft",
  danger: "bg-ra-warn text-on-ra-warn hover:bg-ra-warn/90",
};

/** Action button: 44px minimum height, 14px radius, a spring squeeze on press. Primary is the accent gradient. */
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
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-5 text-body font-semibold press disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT[variant]} ${fullWidth ? "w-full" : ""} ${className}`.trim()}
      {...props}
    />
  );
}
