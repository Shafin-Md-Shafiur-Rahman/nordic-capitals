import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowUpRight, LogOut, Menu, Sparkles, UserRound, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";

import { club } from "@/lib/club-data";
import { useClubProfile } from "@/lib/club-profile";
import { menuLinksQuery, type MenuLink } from "@/lib/site-content";
import { useSignedIn } from "@/lib/use-signed-in";
import { cn } from "@/lib/utils";
import { ClubBadge } from "./ClubBadge";
import { button } from "./styles";

const nav = [
  { to: "/", label: "Home" },
  { to: "/teams", label: "Squad" },
  { to: "/fixtures", label: "Matches" },
  { to: "/news", label: "News" },
  { to: "/achievements", label: "Achievements" },
  { to: "/about", label: "Club" },
  { to: "/contact", label: "Contact" },
] as const;

// Active page: navy text with a gold underline, echoing the stumps on the badge.
const linkClass =
  "relative py-2 text-[0.9375rem] font-medium text-muted-foreground transition-colors hover:text-navy focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";
const activeClass =
  "text-navy after:absolute after:inset-x-0 after:-bottom-[1.15rem] after:h-[3px] after:bg-gold";

const mobileLinkClass =
  "block border-l-[3px] border-transparent py-3 pl-3 font-display text-2xl font-semibold text-muted-foreground";

/** A link an admin added under Admin > Menu links. */
function ExtraLink({
  link,
  mobile,
  onClick,
}: {
  link: MenuLink;
  mobile?: boolean;
  onClick?: () => void;
}) {
  const external = /^https?:\/\//.test(link.url);
  const content = (
    <>
      {link.highlight && <Sparkles className="size-3.5 shrink-0" aria-hidden />}
      {link.label}
      {external && link.new_tab && <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />}
    </>
  );
  const className = link.highlight
    ? cn(
        "menu-highlight inline-flex items-center gap-1.5 rounded-full bg-gold font-semibold whitespace-nowrap text-navy",
        mobile ? "my-2 ml-3 px-4 py-2 font-display text-xl" : "px-3.5 py-1.5 text-[0.9375rem]",
      )
    : cn(
        mobile ? mobileLinkClass : linkClass,
        "inline-flex items-center gap-1 whitespace-nowrap",
        mobile && "flex",
      );
  const target = link.new_tab ? { target: "_blank", rel: "noreferrer" } : {};

  if (external)
    return (
      <a href={link.url} className={className} onClick={onClick} {...target}>
        {content}
      </a>
    );
  return (
    <Link
      to={link.url as "/"}
      className={className}
      onClick={onClick}
      activeProps={
        link.highlight
          ? { "aria-current": "page" }
          : {
              className: mobile ? "text-navy border-l-gold" : activeClass,
              "aria-current": "page",
            }
      }
      {...target}
    >
      {content}
    </Link>
  );
}

export function Header() {
  const { data: extraLinks = [] } = useQuery(menuLinksQuery);
  const profile = useClubProfile();
  const clubName = profile?.clubName ?? club.name;
  const [open, setOpen] = useState(false);
  const signedIn = useSignedIn();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    const { error } = await supabase.auth.signOut({ scope: "local" });
    setSigningOut(false);
    setOpen(false);
    if (error) toast.error("You're still signed in. Try again.");
    else void navigate({ to: "/" });
  }

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:gap-6">
        <Link
          to="/"
          className="flex min-w-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          onClick={() => setOpen(false)}
        >
          <ClubBadge className="size-10 shrink-0 sm:size-11" src={profile?.logoUrl} alt="" />
          <span className="leading-none">
            <span className="block font-display text-[1.25rem] font-semibold whitespace-nowrap text-navy sm:text-[1.375rem]">
              {clubName}
            </span>
            <span className="mt-0.5 hidden text-xs text-muted-foreground min-[400px]:block">
              Cricket club in Finland
            </span>
          </span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-6 xl:flex">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              activeProps={{ className: activeClass, "aria-current": "page" }}
              className={linkClass}
            >
              {item.label}
            </Link>
          ))}
          {extraLinks.map((link) => (
            <ExtraLink key={link.id} link={link} />
          ))}
          <span aria-hidden className="h-5 w-px bg-border" />
          {signedIn ? (
            <>
              <Link
                to="/portal"
                activeProps={{ className: activeClass, "aria-current": "page" }}
                className={`${linkClass} inline-flex items-center gap-1.5`}
              >
                <UserRound className="size-4" aria-hidden /> My page
              </Link>
              <button
                type="button"
                onClick={signOut}
                disabled={signingOut}
                className={`${button.primary} gap-2 py-2.5`}
              >
                <LogOut className="size-4" aria-hidden />
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </>
          ) : (
            <>
              <Link
                to="/signin"
                activeProps={{ className: activeClass, "aria-current": "page" }}
                className={`${linkClass} whitespace-nowrap`}
              >
                Sign in
              </Link>
              <Link to="/register" className={`${button.primary} py-2.5 whitespace-nowrap`}>
                Join the club
              </Link>
            </>
          )}
        </nav>

        <div className="flex items-center gap-2 xl:hidden">
          {!signedIn && (
            <Link
              to="/register"
              onClick={() => setOpen(false)}
              className={`${button.primary} px-3 py-2.5 text-sm whitespace-nowrap`}
            >
              <span>
                Join<span className="hidden min-[380px]:inline"> the club</span>
              </span>
            </Link>
          )}
          <button
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
            className="rounded-md border border-border p-2 text-navy"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav
          id="mobile-nav"
          aria-label="Main"
          className="border-t border-border px-4 pt-2 pb-5 xl:hidden"
        >
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              activeProps={{ className: "text-navy border-l-gold", "aria-current": "page" }}
              onClick={() => setOpen(false)}
              className={mobileLinkClass}
            >
              {item.label}
            </Link>
          ))}
          {extraLinks.map((link) => (
            <ExtraLink key={link.id} link={link} mobile onClick={() => setOpen(false)} />
          ))}
          {signedIn ? (
            <>
              <Link
                to="/portal"
                activeProps={{ className: "text-navy border-l-gold", "aria-current": "page" }}
                onClick={() => setOpen(false)}
                className="block border-l-[3px] border-transparent py-3 pl-3 font-display text-2xl font-semibold text-muted-foreground"
              >
                My page
              </Link>
              <button
                type="button"
                onClick={signOut}
                disabled={signingOut}
                className={`${button.primary} mt-4 w-full gap-2`}
              >
                <LogOut className="size-4" aria-hidden />
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </>
          ) : (
            <>
              <Link
                to="/signin"
                activeProps={{ className: "text-navy border-l-gold", "aria-current": "page" }}
                onClick={() => setOpen(false)}
                className="block border-l-[3px] border-transparent py-3 pl-3 font-display text-2xl font-semibold text-muted-foreground"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                onClick={() => setOpen(false)}
                className={`${button.primary} mt-4 w-full`}
              >
                Join the club
              </Link>
            </>
          )}
        </nav>
      )}
    </header>
  );
}
