"use client";

import type { PublishedSponsorDto } from "../lib/dto";
import { SponsorLogo } from "./sponsor-logo";
import styles from "./sponsor-strip.module.css";

export function SponsorCredit({ sponsors }: { sponsors: PublishedSponsorDto[] }) {
  if (sponsors.length === 0) return null;

  return (
    <ul className={styles.credit} aria-label="Offerto da">
      {sponsors.map((sponsor) => {
        const text = (
          <>
            <span className={styles.creditLabel}>{sponsor.label}</span>
            <span className={styles.creditName}>{sponsor.partnerName}</span>
            {sponsor.logoUrl ? <SponsorLogo sponsor={sponsor} /> : null}
          </>
        );
        return (
          <li key={sponsor.placementId}>
            {sponsor.websiteUrl ? (
              <a href={sponsor.websiteUrl} rel="noopener noreferrer" target="_blank">
                {text}
                <span className={styles.visit}> Visita il sito</span>
              </a>
            ) : (
              text
            )}
          </li>
        );
      })}
    </ul>
  );
}
