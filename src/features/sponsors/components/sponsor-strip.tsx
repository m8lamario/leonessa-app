"use client";

import type { PublishedSponsorDto } from "../lib/dto";
import { SponsorLogo } from "./sponsor-logo";
import styles from "./sponsor-strip.module.css";

export function SponsorStrip({
  sponsors,
  preview,
}: {
  sponsors: PublishedSponsorDto[];
  preview?: boolean;
}) {
  if (sponsors.length === 0) return null;

  const list = (
    <ul className={styles.strip} aria-label="Sponsor">
      {sponsors.map((sponsor) => {
        const inner = (
          <>
            <SponsorLogo sponsor={sponsor} />
            {sponsor.logoUrl ? <span className={styles.name}>{sponsor.partnerName}</span> : null}
            {sponsor.websiteUrl ? <span className={styles.visit}>Visita il sito</span> : null}
          </>
        );
        return (
          <li key={sponsor.placementId}>
            {sponsor.websiteUrl ? (
              <a
                className={styles.item}
                href={sponsor.websiteUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                {inner}
              </a>
            ) : (
              <span className={styles.item}>{inner}</span>
            )}
          </li>
        );
      })}
    </ul>
  );

  if (preview) {
    return <div className={styles.previewFrame}>{list}</div>;
  }
  return list;
}
