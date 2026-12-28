/**
 * Exact integer minor-unit monetary arithmetic utilities.
 * Never use floating-point math for financial totals, taxes, or balances.
 * Default scale: 2 decimal places (e.g. 100 paisa = 1 PKR).
 */

export type MinorUnits = number;

export function toMinorUnits(majorAmount: string | number, decimals = 2): MinorUnits {
  const factor = 10 ** decimals;
  const raw = typeof majorAmount === 'string' ? majorAmount.trim() : String(majorAmount);

  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`Invalid monetary amount: "${raw}"`);
  }

  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [intPart, fracPart = ''] = unsigned.split('.');

  if (fracPart.length > decimals) {
    throw new Error(`Monetary amount exceeds ${decimals} decimal places: "${raw}"`);
  }

  const paddedFrac = fracPart.padEnd(decimals, '0');
  const minor = Number(intPart) * factor + Number(paddedFrac || '0');

  if (!Number.isSafeInteger(minor)) {
    throw new Error(`Monetary amount out of safe integer range: "${raw}"`);
  }

  return negative ? -minor : minor;
}

export function fromMinorUnits(minor: MinorUnits, decimals = 2): string {
  if (!Number.isSafeInteger(minor)) {
    throw new Error(`Expected safe integer minor units, received: ${minor}`);
  }
  const factor = 10 ** decimals;
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const intPart = Math.floor(abs / factor);
  const fracPart = String(abs % factor).padStart(decimals, '0');
  return `${negative ? '-' : ''}${intPart}.${fracPart}`;
}

export function addMinor(...amounts: MinorUnits[]): MinorUnits {
  let total = 0;
  for (const amount of amounts) {
    if (!Number.isSafeInteger(amount)) {
      throw new Error(`Invalid minor unit value: ${amount}`);
    }
    total += amount;
    if (!Number.isSafeInteger(total)) {
      throw new Error('Monetary addition overflow');
    }
  }
  return total;
}

export function subtractMinor(a: MinorUnits, b: MinorUnits): MinorUnits {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) {
    throw new Error('Invalid minor unit value');
  }
  const result = a - b;
  if (!Number.isSafeInteger(result)) {
    throw new Error('Monetary subtraction overflow');
  }
  return result;
}

export function multiplyMinorByQty(unitPriceMinor: MinorUnits, quantity: number): MinorUnits {
  if (!Number.isSafeInteger(unitPriceMinor) || !Number.isFinite(quantity)) {
    throw new Error('Invalid multiplication inputs');
  }
  const result = Math.round(unitPriceMinor * quantity);
  if (!Number.isSafeInteger(result)) {
    throw new Error('Monetary multiplication overflow');
  }
  return result;
}

export function applyBasisPoints(amountMinor: MinorUnits, basisPoints: number): MinorUnits {
  if (!Number.isSafeInteger(amountMinor) || !Number.isInteger(basisPoints)) {
    throw new Error('Basis points must be an integer (100 bps = 1%)');
  }
  // Rounded half away from zero using exact integer math.
  const numerator = amountMinor * basisPoints;
  const half = numerator >= 0 ? 5000 : -5000;
  const result = Math.trunc((numerator + half) / 10000);
  if (!Number.isSafeInteger(result)) {
    throw new Error('Basis points calculation overflow');
  }
  return result;
}

export function formatMoney(
  minor: MinorUnits,
  currency = 'PKR',
  locale = 'en-PK',
  decimals = 2,
): string {
  const majorStr = fromMinorUnits(minor, decimals);
  const numeric = Number(majorStr);
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(numeric);
  } catch {
    return `${currency} ${majorStr}`;
  }
}
