import { type ClassValue, clsx } from 'clsx';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function formatNumber(value: number | undefined | null): string {
  if (value === undefined || value === null) return '0';
  if (value >= 1000000000) {
    return `${(value / 1000000000).toFixed(2)}B`;
  }
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(2)}M`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}K`;
  }
  if (value >= 1) {
    return value.toFixed(0);
  }
  if (value >= 0.01) {
    return value.toFixed(2);
  }
  if (value >= 0.0001) {
    return value.toFixed(4);
  }
  if (value === 0) {
    return '0';
  }
  return value.toFixed(6);
}

export function formatCurrency(value: number | undefined | null): string {
  if (value === undefined || value === null) return '$0';
  return `$${formatNumber(value)}`;
}

export function formatPercent(value: number | undefined | null): string {
  if (value === undefined || value === null) return '0%';
  return `${value.toFixed(2)}%`;
}

export function shortenAddress(address: string, chars = 6): string {
  if (!address) return '';
  return `${address.slice(0, chars)}...${address.slice(-4)}`;
}

export function formatDate(date: string | Date | undefined | null): string {
  if (!date) return '-';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
