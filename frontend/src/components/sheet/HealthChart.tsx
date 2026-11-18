/**
 * 【新規作成】frontend/src/components/sheet/HealthChart.tsx
 * 体調追跡グラフ（F-06）。自作のインライン SVG（印刷でぼやけず、ベクターのまま出力できる）。
 * - 横軸: その週の日数分（開始曜日から順に（月）（火）…）。縦軸: 0〜100（数字は10〜100の10刻み。原紙と同じ。最小の値 5 も枠に収まる、補助線は5刻み）。
 * - 朝の気分（◯）は黒の丸と実線、疲労感（△）は赤の三角と破線。色だけに頼らず形と線種でも区別する。
 * - 未入力の日は点を打たず、線も途切れさせる（前後の点を結ばない）。凡例を表示する。
 * - 疲労感は「疲労感の強さ」（保存値）のまま描く（元気の残量ではない）。
 * - 曜日と曜日の間に縦線を引く（原紙の曜日ごとの区切り。W-03・W-05 とも）。
 * - W-03 と W-05 で同じ部品を使う。W-03（soft）は、罫線をやわらかい色にする。
 * - role="img" と aria-label、日ごとの数値の非表示の表を併記する。
 */
import type { DayData } from "@/types/api";
import { weekdayJa } from "@/lib/date";

interface Props {
  days: DayData[];
  /** true のとき、罫線をやわらかいグレーにする（W-03 の画面用。W-05 の印刷は黒に近い罫線） */
  soft?: boolean;
}

const W = 300; // 用紙の 75mm 幅 × 80mm 高さ（1mm = 4 単位）に合わせた viewBox
const H = 320;
const PL = 28; // 左（縦軸の数字）
const PR = 8;
const PT = 14;
const PB = 40; // 下（曜日と凡例）

export function HealthChart({ days, soft }: Props) {
  const grid = soft ? { major: "#d6d3d1", minor: "#e7e5e4", frame: "#a8a29e", text: "#57534e" } : { major: "#999", minor: "#ddd", frame: "#333", text: "#333" };
  const n = days.length;
  const xAt = (i: number) => PL + ((W - PL - PR) * (i + 0.5)) / n;
  // 縦軸は 0〜100 を上下に並べる（100 が上端、0 が下端。値は 5〜100 の5刻み）
  const y = (v: number) => PT + ((100 - v) / 100) * (H - PT - PB);

  /** 未入力で途切れる線分ごとの点の並び。 */
  const runs = (get: (d: DayData) => number | null): { x: number; y: number }[][] => {
    const out: { x: number; y: number }[][] = [];
    let cur: { x: number; y: number }[] = [];
    days.forEach((d, i) => {
      const v = get(d);
      if (v === null) {
        if (cur.length) out.push(cur);
        cur = [];
      } else cur.push({ x: xAt(i), y: y(v) });
    });
    if (cur.length) out.push(cur);
    return out;
  };
  const morning = runs((d) => d.summary?.morning_mood ?? null);
  const fatigue = runs((d) => d.summary?.fatigue ?? null);
  const label = days
    .map((d) => `${weekdayJa(d.date)}曜: 朝の気分 ${d.summary?.morning_mood ?? "未入力"}、疲労感 ${d.summary?.fatigue ?? "未入力"}`)
    .join("。");

  return (
    <div className="h-full w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label={`体調追跡グラフ。${label}`} preserveAspectRatio="xMidYMid meet">
        {/* 補助線（5刻み）と縦軸の数字（10刻み） */}
        {Array.from({ length: 21 }, (_, i) => i * 5).map((v) => (
          <line key={v} x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} stroke={v % 10 === 0 ? grid.major : grid.minor} strokeWidth={v % 10 === 0 ? 0.6 : 0.4} />
        ))}
        {Array.from({ length: 10 }, (_, i) => 10 + i * 10).map((v) => (
          <text key={v} x={PL - 4} y={y(v) + 3} fontSize="9" textAnchor="end" fill={grid.text}>{v}</text>
        ))}
        {/* 曜日と曜日の間の縦線（画面・印刷とも。原紙の曜日ごとの区切り。日ごとの値を読み取りやすくする） */}
        {Array.from({ length: n - 1 }, (_, i) => PL + ((W - PL - PR) * (i + 1)) / n).map((x) => (
          <line key={x} x1={x} x2={x} y1={PT} y2={H - PB} stroke={grid.major} strokeWidth="0.6" />
        ))}
        <rect x={PL} y={PT} width={W - PL - PR} height={H - PT - PB} fill="none" stroke={grid.frame} strokeWidth="0.8" />
        {/* 横軸（曜日） */}
        {days.map((d, i) => (
          <text key={d.date} x={xAt(i)} y={H - PB + 12} fontSize="9" textAnchor="middle" fill={grid.text}>（{weekdayJa(d.date)}）</text>
        ))}
        {/* 朝の気分: 黒の丸と実線 */}
        {morning.map((r, k) => (
          <g key={`m${k}`}>
            {r.length > 1 && <polyline points={r.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#000" strokeWidth="1.2" />}
            {r.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="4" fill="#fff" stroke="#000" strokeWidth="1.2" />)}
          </g>
        ))}
        {/* 疲労感: 赤の三角と破線 */}
        {fatigue.map((r, k) => (
          <g key={`f${k}`}>
            {r.length > 1 && <polyline points={r.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#d62828" strokeWidth="1.2" strokeDasharray="4 3" />}
            {r.map((p, i) => (
              <polygon key={i} points={`${p.x},${p.y - 5} ${p.x - 4.6},${p.y + 3.6} ${p.x + 4.6},${p.y + 3.6}`} fill="#fff" stroke="#d62828" strokeWidth="1.2" />
            ))}
          </g>
        ))}
        {/* 凡例（記号は図形で描くので、文字には記号を入れない） */}
        <circle cx={PL + 8} cy={H - 10} r="3.5" fill="#fff" stroke="#000" strokeWidth="1.1" />
        <text x={PL + 15} y={H - 7} fontSize="8.5" fill="#222">朝の気分</text>
        <polygon points={`${PL + 100},${H - 14} ${PL + 96},${H - 7} ${PL + 104},${H - 7}`} fill="#fff" stroke="#d62828" strokeWidth="1.1" />
        <text x={PL + 108} y={H - 7} fontSize="8.5" fill="#222">疲労感</text>
      </svg>
      <table className="sr-only">
        <caption>体調追跡グラフの数値</caption>
        <thead><tr><th>曜日</th><th>朝の気分</th><th>疲労感</th></tr></thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}><td>{weekdayJa(d.date)}</td><td>{d.summary?.morning_mood ?? "未入力"}</td><td>{d.summary?.fatigue ?? "未入力"}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
