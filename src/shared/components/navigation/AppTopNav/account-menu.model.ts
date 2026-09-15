export type AccountContextOption = {
  assignmentId: string;
  label: string;
  scopeLabel: string | null;
  isActive: boolean;
  homePath: string;
};

export function contextOptionLabel(option: AccountContextOption): string {
  return option.scopeLabel ? `${option.label} · ${option.scopeLabel}` : option.label;
}

export function nextSelectableIndex(current: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (current + delta + length) % length;
}

export function shouldShowContextSwitcher(contexts: AccountContextOption[]): boolean {
  return contexts.length > 1;
}
