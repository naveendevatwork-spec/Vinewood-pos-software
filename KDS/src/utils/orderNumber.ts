/**
 * Formats any order number to the standardized Vinewood format: VW-001, VW-008, VW-010, etc.
 * Handles existing formats like "VW008", "VW8", "8", or "VW-008".
 */
export function formatDisplayOrderNumber(orderNum?: string | number | null, fallbackId?: string | number | null): string {
  const raw = String(orderNum || (fallbackId ? `VW-${fallbackId}` : '')).trim();
  if (!raw) return 'VW-001';

  // 1. Matches "VW008", "VW8", "vw010"
  const vwNoHyphen = raw.match(/^VW(\d+)$/i);
  if (vwNoHyphen) {
    const num = parseInt(vwNoHyphen[1], 10);
    return `VW-${String(num).padStart(3, '0')}`;
  }

  // 2. Matches "VW-8", "VW-008", "vw-100"
  const vwWithHyphen = raw.match(/^VW-(\d+)$/i);
  if (vwWithHyphen) {
    const num = parseInt(vwWithHyphen[1], 10);
    return `VW-${String(num).padStart(3, '0')}`;
  }

  // 3. Raw number e.g. "8", 8, "008"
  const rawNum = raw.match(/^(\d+)$/);
  if (rawNum) {
    const num = parseInt(rawNum[1], 10);
    return `VW-${String(num).padStart(3, '0')}`;
  }

  // Fallback to raw string if customized format
  return raw;
}
