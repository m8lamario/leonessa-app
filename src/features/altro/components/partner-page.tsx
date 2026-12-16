"use client";

import { Handshake } from "lucide-react";

import { EmptyState, PageContainer } from "@/shared/components";
import { SponsorLogo } from "@/features/sponsors/components/sponsor-logo";
import type { PartnerPageEntry } from "@/features/sponsors/types/sponsors";

import sponsorStyles from "@/features/sponsors/components/sponsor-strip.module.css";

import styles from "../altro.module.css";
import { HubSubheader } from "./hub-subheader";

export function PartnerPage({ partners }: { partners: PartnerPageEntry[] }) {
  return (
    <PageContainer className={styles.page}>
      <HubSubheader
        kicker="Partner"
        lead="Chi sostiene la Coppa Leonessa in questa edizione."
        title="Partner"
      />
      <div className={styles.content}>
        {partners.length === 0 ? (
          <EmptyState
            title="Nessun partner pubblicato"
            message="Quando un partner sarà pubblicato da admin comparirà qui, con logo o nome e il link al sito se disponibile."
          />
        ) : (
          partners.map((partner) => (
            <article className={styles.infoCard} key={partner.placementId}>
              {partner.logoUrl ? (
                <SponsorLogo sponsor={partner} />
              ) : (
                <span className={styles.destinationIcon} aria-hidden="true">
                  <Handshake size={18} />
                </span>
              )}
              <h2>{partner.partnerName}</h2>
              {partner.description ? (
                <p className={styles.emptyCopy}>{partner.description}</p>
              ) : null}
              {partner.websiteUrl ? (
                <p>
                  <a
                    className={sponsorStyles.pageLink}
                    href={partner.websiteUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    Visita il sito
                  </a>
                </p>
              ) : null}
            </article>
          ))
        )}
      </div>
    </PageContainer>
  );
}
