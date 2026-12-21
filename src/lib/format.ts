const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// Formats a date string that may be "YYYY-MM-DD", "YYYY-MM", or just "YYYY"
// into "Mon YYYY" or "YYYY". Never invents a month that isn't in the source.
export function formatMonthYear(date: string | null): string | null {
  if (!date) return null;
  const match = date.match(/^(\d{4})(?:-(\d{2})(?:-\d{2})?)?$/);
  if (!match) return date; // already free-form text (e.g. a range); show as-is
  const [, year, month] = match;
  if (!month) return year;
  const index = parseInt(month, 10) - 1;
  return `${MONTHS[index]} ${year}`;
}
