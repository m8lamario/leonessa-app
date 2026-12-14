import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapabilityForPage, requirePrincipalForPage } from "@/features/auth/server/guards";
import { getPlayerWorkspace } from "@/features/team/server/player-workspace-service";
import { PageContainer, PageHeader } from "@/shared/components";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PlayerWorkspacePage() {
  const principal = await requirePrincipalForPage();
  const teamMemberId = principal.activeAssignment.scope.teamMemberId;
  if (!teamMemberId) {
    redirect("/dashboard");
  }
  // Resource from the DB: a PLAYER assignment may also carry competition/school scope.
  const member = await prisma.teamMember.findFirst({
    where: { id: teamMemberId, leftAt: null },
    select: { team: { select: { competitionId: true, schoolId: true } } },
  });
  if (!member) {
    redirect("/dashboard");
  }
  await requireCapabilityForPage(CAPABILITY.playerSelfRead, {
    teamMemberId,
    competitionId: member.team.competitionId,
    schoolId: member.team.schoolId,
  });
  const view = await getPlayerWorkspace(principal);
  const dateFmt = new Intl.DateTimeFormat("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  });

  return (
    <PageContainer>
      <PageHeader title={view.name} description={`${view.teamName} · ${view.schoolShortName}`} />
      <p>
        {view.isVerifiedPlayer ? "Giocatore verificato" : "Verifica in attesa"}
        {view.jerseyNumber != null ? ` · maglia ${view.jerseyNumber}` : ""}
      </p>
      <p>
        <Link href={`/player/${view.memberId}` as Route}>Profilo giocatore</Link>
      </p>
      <section>
        <h2>Statistiche ufficiali</h2>
        <p>
          Gol {view.stats.goals} · Assist {view.stats.assists} · Gialli {view.stats.yellowCards} ·
          Rossi {view.stats.redCards}
        </p>
        <p>
          Vittorie settimana {view.weeklyWins} · MVP {view.mvpWins}
        </p>
      </section>
      <section>
        <h2>Prossime partite</h2>
        {view.upcoming.length === 0 ? (
          <p>Nessuna partita in programma.</p>
        ) : (
          <ul>
            {view.upcoming.map((match) => (
              <li key={match.id}>
                {match.homeTeam} vs {match.awayTeam} · {dateFmt.format(new Date(match.startAt))}
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageContainer>
  );
}
