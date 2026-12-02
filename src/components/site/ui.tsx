import type { ReactNode } from "react";

/** Navy band at the top of each inner page. */
export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="bg-navy text-white">
      <div className="mx-auto max-w-6xl px-4 pt-14 pb-12 sm:pt-20 sm:pb-16">
        <h1 className="text-[clamp(3rem,8vw,5.5rem)]">{title}</h1>
        {children && <div className="mt-5 max-w-2xl text-lg text-white/75">{children}</div>}
      </div>
    </div>
  );
}

/** Section heading with an optional link aligned to the right. */
export function SectionHeading({
  title,
  action,
  count,
}: {
  title: string;
  action?: ReactNode;
  count?: number;
}) {
  return (
    <div className="flex items-end justify-between gap-6 border-b border-navy pb-3">
      <h2 className="flex items-baseline gap-3 text-[2.25rem] text-navy">
        {title}
        {count !== undefined && (
          <span className="text-2xl font-medium text-muted-foreground">{count}</span>
        )}
      </h2>
      {action && <div className="shrink-0 pb-1 text-[0.9375rem]">{action}</div>}
    </div>
  );
}

/**
 * One row in a match or news list: date on the left, content in the middle,
 * an optional result on the right.
 */
export function ListRow({
  when,
  title,
  detail,
  aside,
  upcoming = false,
}: {
  when: string;
  title: ReactNode;
  detail?: ReactNode;
  aside?: ReactNode;
  upcoming?: boolean;
}) {
  return (
    <li className="grid gap-x-8 gap-y-1 border-b border-border py-6 sm:grid-cols-[11rem_1fr_auto] sm:items-baseline">
      <p className="flex items-center gap-2 text-[0.9375rem] font-medium text-muted-foreground">
        {upcoming && <span aria-hidden className="size-2 shrink-0 rounded-full bg-ball" />}
        {upcoming && <span className="sr-only">Coming up: </span>}
        {when}
      </p>
      <div className="min-w-0">
        <h3 className="text-[1.625rem] leading-tight text-navy">{title}</h3>
        {detail && <div className="mt-1.5 text-muted-foreground">{detail}</div>}
      </div>
      {aside && <div className="mt-2 sm:mt-0 sm:justify-self-end">{aside}</div>}
    </li>
  );
}

/** Gold result tag, e.g. "Runner-up". */
export function ResultTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block border-l-4 border-gold bg-gold/15 py-1 pr-3 pl-2.5 font-display text-xl font-semibold text-navy">
      {children}
    </span>
  );
}
