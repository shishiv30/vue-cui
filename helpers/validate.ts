/** Input validators shared by forms and server checks. */

export const isPhoneNumber = (value: unknown) => /^\d{10}$/.test(String(value));
export const isEmail = (value: unknown) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value));
export const isZipcode = (value: unknown) => /^\d{5}$/.test(String(value));
export const isPrice = (value: unknown) => Number.isInteger(value) && (value as number) > 0;
