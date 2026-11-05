/**
 * Password awal akun pemilik toko: NIB + tanggal pendaftaran (DDMMYYYY, WIB).
 * Contoh: NIB 1234567890123, daftar 5 Nov 2026 → "123456789012305112026".
 */
export function buildDefaultPassword(nib: string, tanggal: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(tanggal);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${nib.trim()}${get('day')}${get('month')}${get('year')}`;
}
