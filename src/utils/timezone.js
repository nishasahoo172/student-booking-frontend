export const RACK_TIMEZONE = "Asia/Kolkata";

/*
  Browser/local timezone.
  Example:
  India  -> Asia/Kolkata
  UK     -> Europe/London
  USA    -> America/New_York
  UAE    -> Asia/Dubai
*/
export function getBrowserTimezone() {
  try {
    return (
      Intl.DateTimeFormat().resolvedOptions().timeZone ||
      RACK_TIMEZONE
    );
  } catch {
    return RACK_TIMEZONE;
  }
}

/*
  All worldwide IANA timezones supported by browser.
*/
export function getSupportedTimezones() {
  try {
    if (
      typeof Intl.supportedValuesOf === "function"
    ) {
      return Intl.supportedValuesOf("timeZone");
    }
  } catch {
    // fallback below
  }

  return [
    RACK_TIMEZONE,
    "UTC",
    getBrowserTimezone(),
  ].filter(
    (value, index, array) =>
      array.indexOf(value) === index
  );
}

/*
  Convert an IST wall-clock Date used by your current
  scheduler into a real instant.

  IMPORTANT:
  This does NOT modify the booking.
  It is only used for DISPLAY conversion.
*/
export function istWallClockDateToInstant(date) {
  if (!(date instanceof Date)) {
    return null;
  }

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const utcMilliseconds = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds()
  );

  // IST = UTC + 05:30
  return new Date(
    utcMilliseconds -
      330 * 60 * 1000
  );
}

/*
  Parse booking startTime/endTime safely.

  If backend gives an ISO value with Z/offset,
  use it as a real instant.

  If backend gives MySQL DATETIME without timezone,
  treat it as IST.
*/
export function parseIstBookingDate(value) {
  if (!value) return null;

  if (value instanceof Date) {
    return istWallClockDateToInstant(value);
  }

  const text = String(value).trim();

  // Already contains timezone information.
  if (
    /Z$/i.test(text) ||
    /[+-]\d{2}:\d{2}$/.test(text)
  ) {
    const date = new Date(text);

    return Number.isNaN(date.getTime())
      ? null
      : date;
  }

  const normalized =
    text.replace(" ", "T");

  const date =
    new Date(`${normalized}+05:30`);

  return Number.isNaN(date.getTime())
    ? null
    : date;
}

export function formatDateInTimezone(
  value,
  timeZone
) {
  const date =
    value instanceof Date
      ? istWallClockDateToInstant(value)
      : parseIstBookingDate(value);

  if (!date) return "";

  return new Intl.DateTimeFormat(
    "en-US",
    {
      timeZone:
        timeZone || RACK_TIMEZONE,

      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
    }
  ).format(date);
}

export function formatTimeInTimezone(
  value,
  timeZone
) {
  const date =
    value instanceof Date
      ? istWallClockDateToInstant(value)
      : parseIstBookingDate(value);

  if (!date) return "";

  return new Intl.DateTimeFormat(
    "en-US",
    {
      timeZone:
        timeZone || RACK_TIMEZONE,

      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }
  ).format(date);
}

export function formatTimeRangeInTimezone(
  startValue,
  endValue,
  timeZone
) {
  const start = formatTimeInTimezone(
    startValue,
    timeZone
  );

  const end = formatTimeInTimezone(
    endValue,
    timeZone
  );

  if (!start || !end) {
    return "";
  }

  return `${start} – ${end}`;
}