/** Input validators shared by forms and server checks. */

export const isPhoneNumber = (value: unknown) => /^\d{10}$/.test(String(value));
export const isEmail = (value: unknown) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value));
export const isZipcode = (value: unknown) => /^\d{5}$/.test(String(value));
export const isPrice = (value: unknown) => Number.isInteger(value) && (value as number) > 0;
/** New passwords: length only; the user service has the last word. */
export const isPassword = (value: unknown) => String(value).length >= 8;
/** One-time code sent by email or SMS. */
export const isCode = (value: unknown) => /^\d{6}$/.test(String(value));
