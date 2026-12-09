import Link from "next/link";
import type { Route } from "next";

import { PageContainer, PageHeader } from "@/shared/components";

import styles from "./admin-home.module.css";

export type AdminHomeLink = {
  href: Route;
  label: string;
  description: string;
};

export function AdminHome({ links }: { links: AdminHomeLink[] }) {
  if (links.length === 0) {
    return (
      <PageContainer className={styles.page}>
        <article className={styles.placeholder}>
          <h1>Area organizzatore</h1>
          <p>Gli strumenti per calendario, referti e punteggio live arrivano a breve.</p>
          <Link href={"/dashboard" as Route}>Torna alla dashboard</Link>
        </article>
      </PageContainer>
    );
  }

  return (
    <PageContainer className={styles.page}>
      <PageHeader
        eyebrow="Control Center"
        title="Pannello organizzatore"
        description="Sezioni del Control Center a cui il tuo ruolo ha accesso."
      />
      <ul className={styles.list}>
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href}>
              <strong>{link.label}</strong>
              <span>{link.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </PageContainer>
  );
}
