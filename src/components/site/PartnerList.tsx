import { siteMediaUrl, type MediaPartner, type Sponsor } from "@/lib/site-content";
import { cn } from "@/lib/utils";

/** Media partner and sponsor cards with logos, used on the home and club pages. */
export function PartnerList({
  partners,
  className,
}: {
  partners: (MediaPartner | Sponsor)[];
  className?: string;
}) {
  return (
    <ul className={cn("grid gap-4 sm:grid-cols-2", className)}>
      {partners.map((partner) => {
        const logo = siteMediaUrl(partner.logo_path);
        const content = (
          <>
            {logo && (
              <img src={logo} alt="" loading="lazy" className="h-14 w-24 shrink-0 object-contain" />
            )}
            <div className="min-w-0">
              <p className="font-display text-2xl font-semibold text-navy">{partner.name}</p>
              {partner.description && (
                <p className="text-muted-foreground">{partner.description}</p>
              )}
            </div>
          </>
        );
        return (
          <li key={partner.id}>
            {partner.website_url ? (
              <a
                href={partner.website_url}
                target="_blank"
                rel="noreferrer"
                className="flex h-full items-center gap-5 rounded-md border border-border bg-card p-5 transition-colors hover:border-navy"
              >
                {content}
              </a>
            ) : (
              <div className="flex h-full items-center gap-5 rounded-md border border-border bg-card p-5">
                {content}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
