import type { ButtonHTMLAttributes } from "react";

interface BigButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "green" | "orange" | "soft" | "ghost" | "amber";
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
    primary:
      "bg-gradient-to-b from-[#AE2261] to-[#8C184C] text-white shadow-[0_10px_24px_-10px_rgba(155,29,86,0.6),inset_0_1px_0_rgba(255,255,255,0.22)] hover:brightness-105",
    secondary:
      "bg-white text-ink border border-line-strong shadow-[0_2px_8px_-2px_rgba(34,20,26,0.08)] hover:bg-surface-warm hover:border-plum/30 hover:text-plum",
    outline:
      "bg-white/90 text-plum border-[1.5px] border-plum/30 shadow-[0_2px_8px_-3px_rgba(155,29,86,0.12)] hover:bg-primary-soft hover:border-plum/50",
    green:
      "bg-gradient-to-b from-[#267040] to-[#1A502D] text-white shadow-[0_10px_24px_-10px_rgba(31,92,53,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] hover:brightness-105",
    orange:
      "bg-gradient-to-b from-[#F58032] to-[#DC611A] text-white shadow-[0_10px_22px_-10px_rgba(236,112,36,0.55),inset_0_1px_0_rgba(255,255,255,0.25)] hover:brightness-105",
    amber:
      "bg-gradient-to-b from-[#FFD269] to-[#F5AA22] text-[#3E2400] shadow-[0_10px_22px_-10px_rgba(234,152,24,0.52),inset_0_1px_0_rgba(255,255,255,0.5)] hover:brightness-105",
    soft:
      "bg-primary-soft text-plum hover:bg-[#F5DCE8]",
    ghost:
      "bg-transparent text-plum underline decoration-plum/30 underline-offset-4 hover:decoration-plum",
  };

  return (
    <button
      type={type}
      className={`inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 py-3 text-[15px] font-bold tracking-[-0.01em] transition-all duration-180 active:scale-[0.975] disabled:cursor-not-allowed disabled:opacity-55 ${
        fullWidth ? "w-full" : ""
      } ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
