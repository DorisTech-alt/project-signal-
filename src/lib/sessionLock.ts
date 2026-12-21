export const INACTIVITY_MS = 5 * 60 * 1000;
export function sessionExpired(lastActivity: number, now = Date.now()): boolean {
  return !Number.isFinite(lastActivity) || now < lastActivity || now - lastActivity >= INACTIVITY_MS;
}
