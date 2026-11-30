import type { ButtonHTMLAttributes, ReactNode } from "react";
export function NeonButton({ children, tone = "blue", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "blue" | "green" | "red" | "gold" | "purple"; children: ReactNode }) {
  return <button className={`neon-button neon-${tone} ${className}`} {...props}>{children}</button>;
}
