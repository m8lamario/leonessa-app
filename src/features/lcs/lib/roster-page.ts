/**
 * Una pagina rosa LCS è valida solo se `players` o `items` è un array.
 * Un oggetto senza array non è una rosa vuota: trattarlo come `[]` cancellerebbe tutti i giocatori.
 */
export function rosterPlayersFromPage<T>(page: { players?: T[] | null; items?: T[] | null }): T[] {
  if (Array.isArray(page.players)) return page.players;
  if (Array.isArray(page.items)) return page.items;
  throw new Error("LCS roster page missing players/items array");
}
