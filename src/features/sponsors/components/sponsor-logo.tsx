"use client";

import Image from "next/image";
import { useState } from "react";

import type { PublishedSponsorDto } from "../lib/dto";
import styles from "./sponsor-strip.module.css";

export function SponsorLogo({
  sponsor,
  className,
}: {
  sponsor: PublishedSponsorDto;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!sponsor.logoUrl || failed) {
    return <span className={styles.name}>{sponsor.partnerName}</span>;
  }
  return (
    <span className={`${styles.pill} ${className ?? ""}`}>
      <Image
        alt={sponsor.partnerName}
        height={24}
        onError={() => setFailed(true)}
        src={sponsor.logoUrl}
        unoptimized
        width={64}
      />
    </span>
  );
}
