import type { ButtonHTMLAttributes } from "react";

interface BigButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "green" | "orange" | "soft" | "ghost";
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
    primary: "bg-plum text-white hover:bg-plum-hover shadow-sm",
    secondary: "bg-white text-plum border-2 border-plum hover:bg-primary-soft",
    outline: "bg-white text-plum border-2 border-plum hover:bg-primary-soft",
    green: "bg-green text-white hover:bg-green-hover shadow-sm",
    orange: "bg-orange text-white hover:brightness-95 shadow-sm",
    soft: "bg-primary-soft text-plum hover:bg-peach/40",
    ghost: "bg-transparent text-plum underline underline-offset-4 hover:opacity-80",
  };

  return (
    <button
      type={type}
      className={`inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-bold transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${
        fullWidth ? "w-full" : ""
      } ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
