/**
 * Universal Indian Standard Time (Asia/Kolkata, UTC+05:30) Formatter
 * Standardizes business-facing timestamps across VINEWOOD:
 * - Bill creation
 * - Service start & stop times
 * - Payment transactions
 * - Invoice reprints
 * Matches the Home page live IST clock.
 */

export function parseToDate(dateInput: string | Date | number | null | undefined): Date | null {
  if (!dateInput) return null;
  if (dateInput instanceof Date) return isNaN(dateInput.getTime()) ? null : dateInput;
  if (typeof dateInput === 'number') return new Date(dateInput);

  let str = String(dateInput).trim();
  if (!str) return null;

  // Handle SQLite standard "YYYY-MM-DD HH:MM:SS" without Z or timezone
  // SQLite CURRENT_TIMESTAMP is UTC, so append Z if no offset is present
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(str)) {
    str = str.replace(' ', 'T') + 'Z';
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(str)) {
    str = str + 'Z';
  }

  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

export function formatISTDateTime(dateInput: string | Date | number | null | undefined): string {
  const d = parseToDate(dateInput);
  if (!d) return '-';

  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });
}

export function formatISTTimeOnly(dateInput: string | Date | number | null | undefined): string {
  const d = parseToDate(dateInput);
  if (!d) return '-';

  return d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });
}

export function formatISTShortTime(dateInput: string | Date | number | null | undefined): string {
  const d = parseToDate(dateInput);
  if (!d) return '-';

  return d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

export function formatISTDateOnly(dateInput: string | Date | number | null | undefined): string {
  const d = parseToDate(dateInput);
  if (!d) return '-';

  return d.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit'
  });
}
