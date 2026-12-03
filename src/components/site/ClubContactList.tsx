import {
  Building2,
  CalendarDays,
  Facebook,
  Globe,
  Instagram,
  Mail,
  Phone,
  type LucideIcon,
} from "lucide-react";

import { formatFounded, type ClubContact } from "@/lib/club-profile";
import { cn } from "@/lib/utils";

type Row = { key: string; label: string; text: string; href?: string; icon: LucideIcon };

/** The club's details in display order, skipping empty ones. */
export function clubContactRows(
  contact: ClubContact,
  { details = true }: { details?: boolean } = {},
): Row[] {
  const host = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  const rows: (Row | false)[] = [
    !!contact.email && {
      key: "email",
      label: "Email",
      text: contact.email,
      href: `mailto:${contact.email}`,
      icon: Mail,
    },
    !!contact.phone && {
      key: "phone",
      label: "Phone",
      text: contact.phone,
      href: `tel:${contact.phone.replace(/\s/g, "")}`,
      icon: Phone,
    },
    !!contact.facebookUrl && {
      key: "facebook",
      label: "Facebook",
      text: host(contact.facebookUrl),
      href: contact.facebookUrl,
      icon: Facebook,
    },
    !!contact.instagramUrl && {
      key: "instagram",
      label: "Instagram",
      text: host(contact.instagramUrl),
      href: contact.instagramUrl,
      icon: Instagram,
    },
    !!contact.websiteUrl && {
      key: "website",
      label: "Website",
      text: host(contact.websiteUrl),
      href: contact.websiteUrl,
      icon: Globe,
    },
    details &&
      !!contact.businessId && {
        key: "business",
        label: "Business ID",
        text: `Business ID ${contact.businessId}`,
        icon: Building2,
      },
    details &&
      !!contact.foundedOn && {
        key: "founded",
        label: "Founded",
        text: `Founded ${formatFounded(contact.foundedOn)}`,
        icon: CalendarDays,
      },
  ];
  return rows.filter(Boolean) as Row[];
}

/** The club's contact details, each with its icon. */
export function ClubContactList({
  contact,
  onDark = false,
  details = true,
  className,
}: {
  contact: ClubContact;
  onDark?: boolean;
  details?: boolean;
  className?: string;
}) {
  const rows = clubContactRows(contact, { details });
  if (rows.length === 0) return null;
  return (
    <ul className={cn("space-y-2.5", className)}>
      {rows.map(({ key, label, text, href, icon: Icon }) => {
        const content = (
          <>
            <Icon
              className={cn("size-4 shrink-0", onDark ? "text-gold" : "text-primary")}
              aria-hidden
            />
            <span className="break-all">{text}</span>
          </>
        );
        const cls = cn(
          "inline-flex items-center gap-2.5",
          onDark ? "text-white/75" : "text-muted-foreground",
        );
        return (
          <li key={key}>
            {href ? (
              <a
                href={href}
                aria-label={`${label}: ${text}`}
                className={cn(cls, onDark ? "hover:text-white" : "hover:text-navy")}
                {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
              >
                {content}
              </a>
            ) : (
              <span className={cls}>{content}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
