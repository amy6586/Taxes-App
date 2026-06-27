import { cn } from "@/lib/utils/cn";

const variants = {
  default: "bg-zinc-800 text-zinc-300",
  blue: "bg-blue-900/50 text-blue-300 border border-blue-800",
  green: "bg-emerald-900/50 text-emerald-300 border border-emerald-800",
  yellow: "bg-amber-900/50 text-amber-300 border border-amber-800",
  red: "bg-red-900/50 text-red-300 border border-red-800",
  gray: "bg-zinc-800 text-zinc-400 border border-zinc-700",
  purple: "bg-purple-900/50 text-purple-300 border border-purple-800",
};

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: keyof typeof variants;
}

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

export function statusVariant(status: string): keyof typeof variants {
  const map: Record<string, keyof typeof variants> = {
    pending: "gray",
    extracting: "blue",
    review: "yellow",
    approved: "green",
    rejected: "red",
  };
  return map[status] ?? "default";
}
