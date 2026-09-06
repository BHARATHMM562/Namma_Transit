export interface ResolvedServiceWindow {
  isExtendedService: boolean;
  activeWindowStart: number; // Epoch ms
  activeWindowEnd: number; // Epoch ms
  serviceDay: string; // YYYY-MM-DD
  endDay: string; // YYYY-MM-DD
  startTimeStr: string; // e.g. "10:30 PM"
  endTimeStr: string; // e.g. "01:00 AM"
  summary: string;
}

const MONTH_NAMES: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

/**
 * Parses time string like "1:00 AM", "1.00 am", "1 am", "01:30 AM", "2:00 AM", "12:30 AM", "11:30 PM"
 * Returns { hour24: number, minute: number }
 */
function parseTimeString(timeStr: string): { hour24: number; minute: number } | null {
  const clean = timeStr.trim().toLowerCase();
  const match = clean.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/);
  if (!match) return null;

  let hour = parseInt(match[1], 10);
  const minute = match[2] ? parseInt(match[2], 10) : 0;
  const meridiem = match[3];

  if (meridiem === 'pm' && hour < 12) {
    hour += 12;
  } else if (meridiem === 'am' && hour === 12) {
    hour = 0;
  }

  return { hour24: hour, minute };
}

/**
 * Automatically calculates the real active start and end datetime window from announcement text
 * with proper midnight rollover anchored to the published date.
 *
 * Rules:
 * - "tonight ... till 1:00 AM" on Day N -> ends 01:00 AM on Day N+1
 * - "tomorrow ... till 2:00 AM" on Day N -> service day is N+1, ends 02:00 AM on Day N+2
 * - "on March 28 ... till 1:30 AM" -> service day is March 28, ends 01:30 AM on March 29
 */
export function resolveActiveServiceWindow(
  text: string,
  publishedDateStr: string,
  category?: string
): ResolvedServiceWindow {
  const lower = text.toLowerCase();
  const isExtensionKeyword =
    lower.includes('extended') ||
    lower.includes('extension') ||
    lower.includes('late night') ||
    lower.includes('late-night') ||
    lower.includes('special match') ||
    lower.includes('special commercial train') ||
    lower.includes('running till') ||
    lower.includes('running until') ||
    lower.includes('services until') ||
    category === 'timings_extensions';

  // Base anchor date from published date (YYYY-MM-DD)
  const [pubYear, pubMonth, pubDay] = publishedDateStr.split('-').map((n) => parseInt(n, 10));
  let serviceYear = pubYear;
  let serviceMonth = pubMonth - 1; // 0-indexed
  let serviceDate = pubDay;

  if (!isExtensionKeyword) {
    const startMs = new Date(serviceYear, serviceMonth, serviceDate, 0, 0, 0).getTime();
    const endMs = new Date(serviceYear, serviceMonth, serviceDate, 23, 59, 59).getTime();
    const sDay = publishedDateStr;

    return {
      isExtendedService: false,
      activeWindowStart: startMs,
      activeWindowEnd: endMs,
      serviceDay: sDay,
      endDay: sDay,
      startTimeStr: '05:00 AM',
      endTimeStr: '11:30 PM',
      summary: 'Regular Revenue Window',
    };
  }

  // 1. Check relative date keywords
  if (lower.includes('tomorrow')) {
    // Tomorrow relative to publish date
    const d = new Date(serviceYear, serviceMonth, serviceDate + 1);
    serviceYear = d.getFullYear();
    serviceMonth = d.getMonth();
    serviceDate = d.getDate();
  } else if (lower.includes('day after tomorrow')) {
    const d = new Date(serviceYear, serviceMonth, serviceDate + 2);
    serviceYear = d.getFullYear();
    serviceMonth = d.getMonth();
    serviceDate = d.getDate();
  } else {
    // Check for explicit date mentions e.g. "on 28 August", "on August 28", "25th"
    const explicitMonthMatch = lower.match(/(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)/);
    const altMonthMatch = lower.match(/(?:on\s+)?(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)\s+(\d{1,2})(?:st|nd|rd|th)?/);

    if (explicitMonthMatch) {
      const explicitDay = parseInt(explicitMonthMatch[1], 10);
      const mName = explicitMonthMatch[2];
      if (MONTH_NAMES[mName] !== undefined) {
        serviceMonth = MONTH_NAMES[mName];
        serviceDate = explicitDay;
      }
    } else if (altMonthMatch) {
      const mName = altMonthMatch[1];
      const explicitDay = parseInt(altMonthMatch[2], 10);
      if (MONTH_NAMES[mName] !== undefined) {
        serviceMonth = MONTH_NAMES[mName];
        serviceDate = explicitDay;
      }
    }
  }

  // 2. Extract end time (e.g. "till 1:00 AM", "until 1:30 AM", "up to 01:00 AM", "till 2 AM")
  let endHour24 = 1; // Default 1:00 AM
  let endMinute = 0;
  let rawEndTimeStr = '01:00 AM';

  const timeMatch = lower.match(/(?:till|until|up to|to)\s*([0-9]{1,2}(?:[:.][0-9]{2})?\s*(?:am|pm)?)/);
  if (timeMatch) {
    const parsed = parseTimeString(timeMatch[1]);
    if (parsed) {
      endHour24 = parsed.hour24;
      endMinute = parsed.minute;
      const h12 = endHour24 % 12 === 0 ? 12 : endHour24 % 12;
      const ampm = endHour24 >= 12 ? 'PM' : 'AM';
      rawEndTimeStr = `${h12.toString().padStart(2, '0')}:${endMinute.toString().padStart(2, '0')} ${ampm}`;
    }
  }

  // 3. Compute active window start:
  // Late-night extensions become active during the evening of the service day (~22:30 / 10:30 PM)
  const windowStartDate = new Date(serviceYear, serviceMonth, serviceDate, 22, 30, 0);
  const activeWindowStart = windowStartDate.getTime();

  // 4. Compute active window end with midnight rollover:
  // If the end time is post-midnight (e.g. < 12 noon, like 00:30, 01:00, 01:30, 02:00 AM),
  // it rolls over to the next calendar date (serviceDate + 1)
  let windowEndDate: Date;
  if (endHour24 < 12) {
    // Post-midnight rollover to Day + 1
    windowEndDate = new Date(serviceYear, serviceMonth, serviceDate + 1, endHour24, endMinute, 0);
  } else {
    // Pre-midnight
    windowEndDate = new Date(serviceYear, serviceMonth, serviceDate, endHour24, endMinute, 0);
  }
  const activeWindowEnd = windowEndDate.getTime();

  const pad = (n: number) => n.toString().padStart(2, '0');
  const sDay = `${serviceYear}-${pad(serviceMonth + 1)}-${pad(serviceDate)}`;
  const eDay = `${windowEndDate.getFullYear()}-${pad(windowEndDate.getMonth() + 1)}-${pad(windowEndDate.getDate())}`;

  return {
    isExtendedService: true,
    activeWindowStart,
    activeWindowEnd,
    serviceDay: sDay,
    endDay: eDay,
    startTimeStr: '10:30 PM',
    endTimeStr: rawEndTimeStr,
    summary: `Extended revenue operations active until ${rawEndTimeStr} on ${windowEndDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`,
  };
}
