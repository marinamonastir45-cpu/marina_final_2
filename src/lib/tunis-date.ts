const tunisDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Tunis",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date in Tunisia (YYYY-MM-DD), whatever the device's time zone. */
export function tunisToday(now = new Date()) {
  return tunisDay.format(now);
}

/** The day after a YYYY-MM-DD date. */
export function nextDay(date: string) {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}
