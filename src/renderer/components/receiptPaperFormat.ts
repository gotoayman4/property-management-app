import type { TFunction } from 'i18next'

/** Format a YYYY-MM string into a readable month name using the given translation function. */
export function formatPeriodMonth(yyyymm: string, t: (key: string) => string): string {
  const [year, month] = yyyymm.split('-')
  const monthNum = parseInt(month, 10)
  const monthName = t(`reports.months.${monthNum}`)
  return `${monthName} ${year}`
}

/** Build receipt-language formatters for translation, dates, and Western-numeral amounts. */
export function createReceiptFormatters(
  t: TFunction,
  receiptLang: 'ar' | 'en'
): {
  rt: (key: string, variables?: Record<string, string | number>) => string
  formatDate: (dateStr: string) => string
  formatAmount: (amount: number, currency: string) => string
} {
  // Use receipt language for i18n — always pass the key with lng override
  const rt = (key: string, variables?: Record<string, string | number>): string => {
    if (variables) {
      return t(key, { ...variables, lng: receiptLang })
    }
    return t(key, { lng: receiptLang })
  }

  // Helper: format date in the receipt language
  const formatDate = (dateStr: string): string => {
    const [y, m, d] = dateStr.split('-')
    const monthNum = parseInt(m, 10)
    if (receiptLang === 'ar') {
      const monthName = t(`reports.months.${monthNum}`, { lng: 'ar' })
      return `${d} ${monthName} ${y}`
    }
    const monthName = t(`reports.months.${monthNum}`, { lng: 'en' })
    return `${monthName} ${d}, ${y}`
  }

  // Format amount with locale. CONSTRAINT: always Western (Latin) numerals even in
  // Arabic receipts — ar-u-nu-latn overrides the default Arabic-Indic digit shaping.
  const formatAmount = (amount: number, currency: string): string => {
    try {
      return (
        new Intl.NumberFormat(receiptLang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(amount) +
        ' ' +
        currency
      )
    } catch {
      return amount.toLocaleString('en-US') + ' ' + currency
    }
  }
  return { rt, formatDate, formatAmount }
}
