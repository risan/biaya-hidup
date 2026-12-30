import { intlLocale } from './i18n.js';

export const formatDate = (isoDate, locale) =>
  new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );

export const formatNumber = (value, locale) => new Intl.NumberFormat(intlLocale(locale)).format(value);

export const formatList = (words, locale) => new Intl.ListFormat(intlLocale(locale)).format(words);

export const formatRupiah = (value, locale) => `Rp${formatNumber(Math.round(value), locale)}`;

// Electricity has a price in cents.
export const formatTariff = (value, locale) =>
  `Rp${new Intl.NumberFormat(intlLocale(locale), { minimumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value)}`;

// Without a digit after the comma.
export const formatShare = (value, locale) =>
  new Intl.NumberFormat(intlLocale(locale), { style: 'percent', maximumFractionDigits: 0 }).format(value);

// The source rounds its prices to 50 rupiah, so an average must not look more exact.
export const roundPrice = (value) => Math.round(value / 50) * 50;

export const formatPrice = (value, locale) =>
  value === null || value === undefined ? '–' : formatRupiah(roundPrice(value), locale);

// 0.0123 is "+1,2%" in Indonesian.
export const formatChange = (value, locale) =>
  value === null || value === undefined
    ? '–'
    : new Intl.NumberFormat(intlLocale(locale), {
        style: 'percent',
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
        signDisplay: 'exceptZero',
      }).format(value);

// 42,500 is "42,5 rb" in Indonesian.
export const formatShort = (value, locale) =>
  new Intl.NumberFormat(intlLocale(locale), { notation: 'compact', maximumFractionDigits: 1 }).format(value);

export const formatBytes = (bytes) =>
  bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KiB` : `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;

// A higher price is bad news for a buyer, so it has the colour of a warning.
export const changeTone = (value) => (Math.abs(value ?? 0) < 0.0005 ? 'is-flat' : value > 0 ? 'is-up' : 'is-down');

// Inflation has two decimals, as at BPS: 3.01 is "3,01%" in Indonesian.
export const formatPercent = (value, locale) =>
  value === null || value === undefined
    ? '–'
    : new Intl.NumberFormat(intlLocale(locale), {
        style: 'percent',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value / 100);

// The human development index, from 0 to 100, as BPS writes it: 76.59 is "76,59" in Indonesian.
export const formatIndex = (value, locale) =>
  value === null || value === undefined
    ? '–'
    : new Intl.NumberFormat(intlLocale(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);

// 2026-11 is "November 2026".
export const formatMonth = (month, locale, style = 'long') =>
  new Intl.DateTimeFormat(intlLocale(locale), { month: style, year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
