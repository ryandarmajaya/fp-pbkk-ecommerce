import { ValidateBy, ValidateIf } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Memastikan tanggal benar-benar ada di kalender.
export function isCalendarDate(value: unknown): boolean {
  if (typeof value !== 'string' || !DATE.test(value)) return false;
  if (!value.startsWith('20')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export const IsCalendarDate = () =>
  ValidateBy({
    name: 'isCalendarDate',
    validator: {
      validate: isCalendarDate,
      defaultMessage: (args) =>
        `${args?.property} harus tanggal yang valid (YYYY-MM-DD)`,
    },
  });

// Field boleh tidak dikirim, tetapi tidak boleh null.
export const IsOmittable = () =>
  ValidateIf((_, value: unknown) => value !== undefined);
