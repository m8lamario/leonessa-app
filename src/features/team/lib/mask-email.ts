/** Mask an email for display: mario@dominio.it → m***@d***.it */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0 || at === trimmed.length - 1) return "***";
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  const domainName = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : "";
  const localHead = local.charAt(0) || "*";
  const domainHead = domainName.charAt(0) || "*";
  return `${localHead}***@${domainHead}***${tld}`;
}
