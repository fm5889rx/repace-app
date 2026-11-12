/**
 * 【新規作成】frontend/src/lib/date.ts
 * 日付の計算（YYYY-MM-DD の文字列を、タイムゾーンに依存せず扱う）。
 * 表示は日本時間の暦の日付だけを使うため、UTC の正午に固定して Date を作る。
 */
const WEEKDAY_JA = ["日", "月", "火", "水", "木", "金", "土"];

/** YYYY-MM-DD を Date（UTC 正午）にする。 */
export function parseDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

/** Date を YYYY-MM-DD にする。 */
export function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** 日付に n 日を足す。 */
export function addDays(s: string, n: number): string {
  const d = parseDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return formatDate(d);
}

/** 曜日（0=日〜6=土）。 */
export function weekdayOf(s: string): number {
  return parseDate(s).getUTCDay();
}

/** 曜日の1文字（月・火…）。 */
export function weekdayJa(s: string): string {
  return WEEKDAY_JA[weekdayOf(s)];
}

/** 「11/3 (火)」の形式。 */
export function mdWithWeekday(s: string): string {
  const d = parseDate(s);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} (${weekdayJa(s)})`;
}

/** 「11/3」の形式。 */
export function md(s: string): string {
  const d = parseDate(s);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

/** 日付の日（1〜31）。 */
export function dayOfMonth(s: string): number {
  return parseDate(s).getUTCDate();
}

/** 週の開始日（週開始曜日 weekStartDay の日）を求める。 */
export function weekStartOf(s: string, weekStartDay: number): string {
  const diff = (weekdayOf(s) - weekStartDay + 7) % 7;
  return addDays(s, -diff);
}

/** 「令和8年 11月」「令和8年 11,12月」「令和8年 12月 〜 令和9年 1月」の見出し（F-07）。 */
export function reiwaHeading(startDate: string, endDate: string): string {
  const s = parseDate(startDate);
  const e = parseDate(endDate);
  const sy = s.getUTCFullYear() - 2018;
  const ey = e.getUTCFullYear() - 2018;
  const sm = s.getUTCMonth() + 1;
  const em = e.getUTCMonth() + 1;
  if (sy !== ey) return `令和${sy}年 ${sm}月 〜 令和${ey}年 ${em}月`;
  if (sm !== em) return `令和${sy}年 ${sm},${em}月`;
  return `令和${sy}年 ${sm}月`;
}

/** 月カレンダーの行（週ごとの日付の配列。日曜始まり。月外の日は null）。 */
export function monthMatrix(year: number, month: number): (string | null)[][] {
  const first = new Date(Date.UTC(year, month - 1, 1, 12));
  const days = new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
  const rows: (string | null)[][] = [];
  let row: (string | null)[] = Array(first.getUTCDay()).fill(null);
  for (let d = 1; d <= days; d++) {
    row.push(formatDate(new Date(Date.UTC(year, month - 1, d, 12))));
    if (row.length === 7) {
      rows.push(row);
      row = [];
    }
  }
  if (row.length) rows.push([...row, ...Array(7 - row.length).fill(null)]);
  return rows;
}
