import { cn } from "@/lib/utils";

// Shared look for the public site. Square-cornered buttons, no lift on hover.
const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-md px-5 py-3 text-[0.9375rem] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2";

export const button = {
  primary: cn(buttonBase, "bg-navy text-white hover:bg-primary focus-visible:outline-ring"),
  secondary: cn(
    buttonBase,
    "border border-navy/25 bg-card text-navy hover:border-navy focus-visible:outline-ring",
  ),
  onDark: cn(buttonBase, "bg-white text-navy hover:bg-sky focus-visible:outline-white"),
  outlineOnDark: cn(
    buttonBase,
    "border border-white/40 text-white hover:border-white hover:bg-white/10 focus-visible:outline-white",
  ),
};

export const textLink =
  "font-semibold text-primary underline decoration-primary/30 underline-offset-4 transition-colors hover:decoration-primary";
