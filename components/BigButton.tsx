import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost";

export interface BigButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
  children: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-on-primary hover:bg-primary-hover active:scale-[0.99] border border-transparent",
  secondary:
    "bg-surface text-ink hover:bg-surface-muted border border-line-strong active:scale-[0.99]",
  ghost:
    "bg-transparent text-primary hover:bg-primary-soft border border-transparent active:scale-[0.99]",
};

export function BigButton({
  variant = "primary",
  fullWidth = true,
  className = "",
  type = "button",
  children,
  ...props
}: BigButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-base font-semibold tracking-tight transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55 ${
        fullWidth ? "w-full" : ""
      } ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
