import type { ButtonHTMLAttributes } from "react";

interface BigButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "green" | "orange" | "soft" | "ghost" | "amber" | "dark";
  fullWidth?: boolean;
}

export function BigButton({
  variant = "primary",
  fullWidth = true,
  className = "",
  type = "button",
  ...props
}: BigButtonProps) {
  const styles: Record<NonNullable<BigButtonProps["variant"]>, string> = {
    primary: "bg-plum text-white hover:bg-plum-hover",
    secondary: "bg-surface text-ink border border-line-strong hover:bg-surface-muted",
    outline: "bg-transparent text-plum border border-plum hover:bg-plum-soft",
    green: "bg-green text-white hover:opacity-92",
    orange: "bg-orange text-white hover:opacity-92",
    amber: "bg-marigold text-ink hover:opacity-92",
    soft: "bg-plum-soft text-plum hover:bg-[#ecd4e0]",
    ghost: "bg-transparent text-muted hover:text-ink underline underline-offset-4",
    dark: "bg-dark-surface text-white border border-dark-line hover:bg-[#4d2538]",
  };

  return (
    <button
      type={type}
      className={`inline-flex h-[50px] min-h-[50px] cursor-pointer items-center justify-center gap-2 rounded-[17px] px-5 text-[15px] font-bold tracking-[-0.005em] transition-colors duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
        fullWidth ? "w-full" : ""
      } ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
