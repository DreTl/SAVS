export const REGISTRATION_FORMAT = 'BCS/XXXXX/XXXX/(DT/DF)';
export const REGISTRATION_EXAMPLE = 'BCS/12345/6789/DT';
export const REGISTRATION_REGEX = /^BCS\/\d{5}\/\d{4}\/(DT|DF)$/i;

export function normalizeRegistrationNumber(value) {
  return (value || '').trim().toUpperCase();
}

export function validateRegistrationNumber(value) {
  const normalized = normalizeRegistrationNumber(value);
  if (!REGISTRATION_REGEX.test(normalized)) {
    return {
      valid: false,
      message: `Use format ${REGISTRATION_FORMAT} (e.g. ${REGISTRATION_EXAMPLE.toLowerCase()})`,
    };
  }
  return { valid: true, value: normalized };
}

export function formatRegistrationInput(value) {
  const cleaned = (value || '').toUpperCase().replace(/[^A-Z0-9/]/g, '');
  return cleaned.slice(0, 18);
}
