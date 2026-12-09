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
  return (
    <PageContainer className={styles.page}>
      <PageHeader
        eyebrow="Control Center"
        title="Pannello organizzatore"
        description="Sezioni del Control Center a cui il tuo ruolo ha accesso."
      />
      {links.length === 0 ? (
        <p className={styles.empty}>
          Non ci sono altre sezioni aperte per questo ruolo. Resta in questa pagina: non vieni
          reindirizzato alla dashboard.
        </p>
      ) : (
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
      )}
    </PageContainer>
  );
}
