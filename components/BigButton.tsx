import type { ButtonHTMLAttributes } from "react";

interface BigButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | "primary"
    | "secondary"
    | "outline"
    | "green"
    | "orange"
    | "soft"
    | "ghost"
    | "amber"
    | "whiteDark"
    | "dark";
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
    primary: "pitaara-btn-primary text-white font-bold",
    secondary: "bg-white text-[#1F1A1D] border border-[#F1E6D6] font-semibold",
    outline: "bg-white text-[#B8430A] border border-[#B8430A] font-semibold",
    green: "bg-[#2F6B1F] text-white border-0 font-semibold",
    orange: "pitaara-btn-primary text-white font-bold",
    amber: "bg-[#FFC22E] text-[#2A0B1E] border-0 font-bold min-h-[54px] rounded-[16px] text-[16px]",
    whiteDark: "bg-white text-[#24141C] border-0 font-semibold",
    soft: "bg-[#FFE6CF] text-[#B8430A] border-0 font-semibold",
    ghost: "bg-transparent text-inherit border-0 font-semibold",
    dark: "bg-[#351503] text-white border-0 font-semibold",
  };

  return (
    <button
      type={type}
      className={`inline-flex min-h-[52px] flex-none cursor-pointer items-center justify-center gap-2 rounded-[14px] px-5 text-[15px] transition-transform disabled:cursor-not-allowed disabled:opacity-50 ${
        fullWidth ? "w-full" : ""
      } ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
