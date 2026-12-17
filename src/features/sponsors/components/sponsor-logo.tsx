"use client";

import Image from "next/image";
import { useState } from "react";

import type { PublishedSponsorDto } from "../lib/dto";
import { shouldShowPartnerLogoImage } from "../lib/logo-display";
import styles from "./sponsor-strip.module.css";

export function SponsorLogo({
  sponsor,
  className,
}: {
  sponsor: PublishedSponsorDto;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  if (!shouldShowPartnerLogoImage(sponsor.logoUrl, failed)) {
    return null;
  }

  return (
    <span
      aria-hidden="true"
      className={[loaded ? styles.pill : styles.logoPending, className].filter(Boolean).join(" ")}
    >
      <Image
        alt=""
        height={24}
        onError={() => setFailed(true)}
        onLoad={() => setLoaded(true)}
        src={sponsor.logoUrl}
        unoptimized
        width={64}
      />
    </span>
  );
}
