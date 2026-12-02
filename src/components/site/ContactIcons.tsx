import { Facebook, Mail, MessageCircle, Phone } from "lucide-react";

import { Initials } from "@/components/site/Initials";
import { squadPhotoUrl } from "@/lib/players";
import { siteMediaUrl, whatsappUrl } from "@/lib/site-content";
import { cn } from "@/lib/utils";

type Contacts = {
  name: string;
  facebook_url: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
};

const iconLink =
  "inline-flex size-9 items-center justify-center rounded-full border border-border text-navy transition-colors hover:border-navy hover:bg-navy hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy";

/** Round icon links for a management member's Facebook, email, phone and WhatsApp. */
export function ContactIcons({
  name,
  facebook_url,
  email,
  phone,
  whatsapp,
  className,
}: Contacts & { className?: string }) {
  const links = [
    facebook_url && { href: facebook_url, label: "Facebook", icon: Facebook, external: true },
    email && { href: `mailto:${email}`, label: "Email", icon: Mail, external: false },
    phone && {
      href: `tel:${phone.replace(/\s/g, "")}`,
      label: "Call",
      icon: Phone,
      external: false,
    },
    whatsapp && {
      href: whatsappUrl(whatsapp),
      label: "WhatsApp",
      icon: MessageCircle,
      external: true,
    },
  ].filter(Boolean) as { href: string; label: string; icon: typeof Mail; external: boolean }[];

  if (links.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {links.map(({ href, label, icon: Icon, external }) => (
        <li key={label}>
          <a
            href={href}
            className={iconLink}
            aria-label={`${label}: ${name}`}
            title={label}
            {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
          >
            <Icon className="size-4" aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Email, phone and WhatsApp written out with an icon each, plus Facebook. */
export function ContactList({
  name,
  facebook_url,
  email,
  phone,
  whatsapp,
  className,
  onDark = false,
}: Contacts & { className?: string; onDark?: boolean }) {
  const rows = [
    email && { href: `mailto:${email}`, label: "Email", text: email, icon: Mail, external: false },
    phone && {
      href: `tel:${phone.replace(/\s/g, "")}`,
      label: "Phone",
      text: phone,
      icon: Phone,
      external: false,
    },
    whatsapp && {
      href: whatsappUrl(whatsapp),
      label: "WhatsApp",
      text: whatsapp,
      icon: MessageCircle,
      external: true,
    },
    facebook_url && {
      href: facebook_url,
      label: "Facebook",
      text: "Facebook",
      icon: Facebook,
      external: true,
    },
  ].filter(Boolean) as {
    href: string;
    label: string;
    text: string;
    icon: typeof Mail;
    external: boolean;
  }[];

  if (rows.length === 0) return null;
  return (
    <ul className={cn("space-y-1.5 text-sm", className)}>
      {rows.map(({ href, label, text, icon: Icon, external }) => (
        <li key={label}>
          <a
            href={href}
            className={cn(
              "group inline-flex max-w-full items-center gap-2 transition-colors",
              onDark ? "text-white/80 hover:text-white" : "text-muted-foreground hover:text-navy",
            )}
            aria-label={`${label} ${name}: ${text}`}
            {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
          >
            <Icon
              className={cn("size-4 shrink-0", onDark ? "text-gold" : "text-primary")}
              aria-hidden
            />
            <span className="truncate underline decoration-transparent underline-offset-4 group-hover:decoration-current">
              {text}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** A management member's photo, or their initials. */
export function MemberPhoto({
  name,
  photo_path,
  player_photo_path,
  className = "size-14 text-xl",
}: {
  name: string;
  photo_path: string | null;
  /** The linked player's profile photo, used when there's no board photo. */
  player_photo_path?: string | null;
  className?: string;
}) {
  const url = siteMediaUrl(photo_path) ?? squadPhotoUrl(player_photo_path);
  return url ? (
    <img src={url} alt="" className={cn("shrink-0 rounded-full object-cover", className)} />
  ) : (
    <Initials name={name} className={cn("shrink-0", className)} />
  );
}
