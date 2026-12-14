export const RITUS = [
  { name: "Shishira", sanskrit: "शिशिर", dates: "Mid-Jan — mid-Mar", tone: "winter", image: "/assets/images/shishira-morning.webp", alt: "A solitary tree in a misty winter field at dawn" },
  { name: "Vasanta", sanskrit: "वसन्त", dates: "Mid-Mar — mid-May", tone: "spring", image: "/assets/images/vasanta-bloom.webp", alt: "Wildflowers illuminated by sunlight in a forest" },
  { name: "Grishma", sanskrit: "ग्रीष्म", dates: "Mid-May — mid-Jul", tone: "summer", image: "/assets/images/grishma-citrus.webp", alt: "A colorful arrangement of citrus and seasonal fruit" },
  { name: "Varsha", sanskrit: "वर्षा", dates: "Mid-Jul — mid-Sep", tone: "rain", image: "/assets/images/varsha-rain.webp", alt: "Rain droplets across lush green leaves" },
  { name: "Sharad", sanskrit: "शरद्", dates: "Mid-Sep — mid-Nov", tone: "autumn", image: "/assets/images/sharad-lake.webp", alt: "Autumn trees reflected in a misty lake at dawn" },
  { name: "Hemanta", sanskrit: "हेमन्त", dates: "Mid-Nov — mid-Jan", tone: "hemanta", image: "/assets/images/hemanta-forest.webp", alt: "Golden morning light and mist across a forest" },
];

const transitions = [
  { month: 0, day: 15, ritu: "Shishira" }, { month: 2, day: 15, ritu: "Vasanta" },
  { month: 4, day: 15, ritu: "Grishma" }, { month: 6, day: 15, ritu: "Varsha" },
  { month: 8, day: 15, ritu: "Sharad" }, { month: 10, day: 15, ritu: "Hemanta" },
];
const DAY_MS = 86400000;
const dateKey = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
const localDate = (year, month, day) => new Date(year, month, day);

export function getRituContext(now = new Date()) {
  const year = now.getFullYear();
  const today = dateKey(now);
  const all = [];
  for (let y = year - 2; y <= year + 2; y += 1) {
    for (const item of transitions) all.push({ ...item, date: localDate(y, item.month, item.day) });
  }
  all.sort((a, b) => a.date - b.date);
  const currentIndex = all.findIndex((item) => dateKey(item.date) > today) - 1;
  const index = Math.max(1, Math.min(currentIndex, all.length - 2));
  const active = all[index];
  const next = all[index + 1];
  const previous = all[index - 1];
  const nearby = all.map((item) => ({ ...item, offset: Math.round((today - dateKey(item.date)) / DAY_MS) }))
    .filter((item) => item.offset >= -7 && item.offset < 7)
    .sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset))[0] || null;
  return {
    current: RITUS.find((item) => item.name === active.ritu),
    previous: RITUS.find((item) => item.name === previous.ritu),
    upcoming: RITUS.find((item) => item.name === next.ritu),
    previousTransition: active.date,
    upcomingTransition: next.date,
    sandhi: nearby ? {
      date: nearby.date,
      previous: RITUS.find((item) => item.name === all[all.findIndex((entry) => dateKey(entry.date) === dateKey(nearby.date)) - 1]?.ritu),
      upcoming: RITUS.find((item) => item.name === nearby.ritu),
      offsetDays: nearby.offset,
      dayNumber: nearby.offset + 8,
      startsAt: localDate(nearby.date.getFullYear(), nearby.date.getMonth(), nearby.date.getDate() - 7),
      endsAtExclusive: localDate(nearby.date.getFullYear(), nearby.date.getMonth(), nearby.date.getDate() + 7),
    } : null,
    daysUntilNextTransition: Math.round((dateKey(next.date) - today) / DAY_MS),
  };
}

export function formatCalendarDate(date, locale = "en-IN") {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(date);
}
