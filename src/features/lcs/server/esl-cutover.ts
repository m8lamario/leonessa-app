import "server-only";

import { isLcsSportsSyncEnabled } from "@/features/lcs/lib/flags";
import { logger } from "@/lib/logger";

import { hasImportedLcsMatchesForRuntimeCup } from "./sync-service";

export type EslCutoverDecision = "lcs" | "esl" | "skip-lcs-present";

/**
 * Opzione B + rollback (sezione 8):
 * - flag sports sync acceso → usa LCS, salta ESL
 * - flag spento ma partite LCS già importate sulla coppa runtime → NON rilanciare ESL
 *   (evita doppioni/overwrite); logga un avviso
 * - flag spento e nessuna partita LCS → ESL come oggi
 */
export async function resolveEslCutover(): Promise<EslCutoverDecision> {
  if (isLcsSportsSyncEnabled()) return "lcs";
  if (await hasImportedLcsMatchesForRuntimeCup()) {
    logger.warn("LCS matches present on runtime cup; ESL sync skipped to avoid duplicates");
    return "skip-lcs-present";
  }
  return "esl";
}
