"use client";

import type { PublishedSponsorDto } from "../lib/dto";
import { SponsorLogo } from "./sponsor-logo";
import styles from "./sponsor-strip.module.css";

export function SponsorStrip({
  sponsors,
  preview,
  className,
}: {
  sponsors: PublishedSponsorDto[];
  preview?: boolean;
  className?: string;
}) {
  if (sponsors.length === 0) return null;

  const list = (
    <ul className={[styles.strip, className].filter(Boolean).join(" ")} aria-label="Sponsor">
      {sponsors.map((sponsor) => {
        const inner = (
          <>
            <SponsorLogo sponsor={sponsor} />
            <span className={styles.name}>{sponsor.partnerName}</span>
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
