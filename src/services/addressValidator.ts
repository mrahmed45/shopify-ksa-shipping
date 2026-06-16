import { ShopifyAddress, AddressValidationResult } from '../types/shopify';

// Saudi National Address validation.
// A Saudi national address commonly includes: building number, street name,
// district, city and a 5-digit postal (ZIP) code. For the MVP we validate the
// fields available on a Shopify order: city, street (address1) and ZIP.

const KNOWN_SAUDI_CITIES = new Set([
  'riyadh',
  'jeddah',
  'mecca',
  'makkah',
  'medina',
  'madinah',
  'dammam',
  'khobar',
  'al khobar',
  'dhahran',
  'taif',
  'tabuk',
  'buraidah',
  'khamis mushait',
  'abha',
  'najran',
  'jubail',
  'yanbu',
  'hail',
  'hofuf',
  'al hofuf',
  'jizan',
  'al qatif',
  'qatif',
  'الرياض',
  'جدة',
  'مكة',
  'مكة المكرمة',
  'المدينة',
  'المدينة المنورة',
  'الدمام',
  'الخبر',
  'الظهران',
  'الطائف',
  'تبوك',
  'بريدة',
  'خميس مشيط',
  'أبها',
  'نجران',
  'الجبيل',
  'ينبع',
  'حائل',
  'الهفوف',
  'جازان',
  'القطيف',
]);

// Saudi postal codes are exactly 5 digits.
const SAUDI_ZIP_REGEX = /^\d{5}$/;

export const ADDRESS_REVIEW_NOTE =
  'تنبيه: العنوان بحاجة للتدقيق لتقليل احتمالية الارتجاع (RTO)';

function normalize(value?: string | null): string {
  return (value ?? '').trim();
}

export function validateSaudiAddress(address?: ShopifyAddress | null): AddressValidationResult {
  const issues: string[] = [];

  if (!address) {
    return { valid: false, issues: ['missing_address'] };
  }

  const city = normalize(address.city);
  const street = normalize(address.address1);
  const zip = normalize(address.zip);

  if (!street) {
    issues.push('missing_street');
  }

  if (!city) {
    issues.push('missing_city');
  } else if (!KNOWN_SAUDI_CITIES.has(city.toLowerCase())) {
    issues.push('unclear_city');
  }

  if (!zip) {
    issues.push('missing_zip');
  } else if (!SAUDI_ZIP_REGEX.test(zip)) {
    issues.push('invalid_zip');
  }

  return { valid: issues.length === 0, issues };
}
