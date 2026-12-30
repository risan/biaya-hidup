// Runs both at build time and in the browser, so it must not import Node modules.
export const DEFAULT_LOCALE = 'id';
export const LOCALES = ['id', 'en'];

const INTL_LOCALES = { id: 'id-ID', en: 'en-US' };

export const intlLocale = (locale) => INTL_LOCALES[locale] ?? INTL_LOCALES[DEFAULT_LOCALE];

// The pages of this site. JSON, CSV, and zip files are the same in every language, so their paths stay as they are.
// A food and a city have their own page: /harga/telur-ayam/ and /kota/bandung/.
const PAGE_HREF =
  /^\/(?:[?#].*)?$|^\/(?:harga\/[a-z0-9-]+|kota(?:\/[a-z-]+)?|pangan|inflasi|upah(?:\/(?:layak|umk(?:\/[a-z-]+)?))?|pendapatan|sewa|gaji|sekolah|angkutan|air|bbm(?:\/(?:spbu|lpg))?|listrik|perbandingan|download|sources)\/(?:[?#].*)?$/;

export function localizeHref(href, locale) {
  if (locale === DEFAULT_LOCALE || !PAGE_HREF.test(href)) {
    return href;
  }

  return `/${locale}${href}`;
}

// The static paths of a page in every language, for the `[...lang]` route: no prefix for the default language.
export function localePaths(entries = [{}]) {
  return LOCALES.flatMap((locale) =>
    entries.map(({ params, props }) => ({
      params: { lang: locale === DEFAULT_LOCALE ? undefined : locale, ...params },
      props,
    })),
  );
}

export const anchor = (href, text) => `<a href="${href}">${text}</a>`;

// The path of a page without its language prefix: /en/kota/ and /kota/ are the same page.
export function unlocalizedPath(pathname) {
  const stripped = pathname.replace(/^\/en(?=\/|$)/, '');

  return stripped === '' ? '/' : stripped;
}
