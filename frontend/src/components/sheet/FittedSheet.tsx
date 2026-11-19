"use client";

/**
 * 【変更】frontend/src/components/sheet/FittedSheet.tsx（新規作成: Ver.1.0.23。Ver.1.0.24 で測り方を変更）
 * 文字サイズの自動縮小つきの記録表シート（W-03 の画面と W-05 のプレビュー・印刷で共通）。
 * 日記・食事の枠と所感の枠は、中身があふれる場合だけ、標準 9pt から 6pt まで 0.5pt ずつ下げて収める
 * （描画後に高さを測って判定する。設計書 F-07 の 2.2）。収まる最小の段階を、中身が変わるたびに求め直す。
 * - 段階は、画面の外に置いた測定用のシート（見えないが、表示はされている）の枠で、文字サイズを直接書き換えて測り、
 *   収まった段階を React の状態に反映する（Sheet を作り直さないので、W-03 の入力欄（目標・所感）のフォーカスは外れない）。
 *   測定用のシートは document.body 直下（Portal）に置く。W-05 は PC 用・スマホ用の枠の片方が display:none なので、
 *   その中に置くと測定用のシートまで高さ 0 になる。
 *   見えるシート自身で測らないのは、W-05 の PC 用・スマホ用のどちらかが display:none になり、高さ 0 で測って
 *   標準の 9pt のままになる（狭い窓でプレビューして、そのまま印刷すると最終日が切れる）のを防ぐため。
 *   シートの寸法は窓の大きさによらず一定（幅 277mm）なので、測定用のシートで測った結果が、どちらの表示にも使える。
 * - W-03 の所感の枠は、中身が入力欄（textarea）なので、縮小しない（fitNote を false にする）。
 */
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Sheet } from "./Sheet";
import type { SheetInteractive, SheetTone } from "./Sheet";
import { pt } from "@/lib/unit";
import type { WeekData } from "@/types/api";

/** 文字サイズの段階（pt）。先頭が標準、末尾が下限。 */
export const FIT_STEPS = [9, 8.5, 8, 7.5, 7, 6.5, 6];

/** 内容が変わったら文字サイズの判定をやり直すための署名。 */
export function signature(w: WeekData): string {
  return JSON.stringify([w.start_date, w.weekly_goal, w.weekly_reflection, w.days.map((d) => d.summary && [d.summary.diary, d.summary.breakfast, d.summary.lunch, d.summary.snack, d.summary.dinner, d.summary.alcohol])]);
}

/** 枠の文字サイズを段階ごとに直接変えて、あふれない最初の段階（添字）を返す。 */
function fitIndex(el: HTMLElement): number {
  const saved = el.style.fontSize;
  let i = 0;
  for (; i < FIT_STEPS.length - 1; i++) {
    el.style.fontSize = pt(FIT_STEPS[i]);
    if (el.scrollHeight <= el.clientHeight + 1) break;
  }
  el.style.fontSize = saved;
  return i;
}

/** 変化しない値の購読（useSyncExternalStore 用。何もしない）。 */
const subscribeNone = () => () => {};

interface Props {
  week: WeekData;
  tone?: SheetTone;
  watermark?: boolean;
  interactive?: SheetInteractive;
  goalSlot?: React.ReactNode;
  reflectionSlot?: React.ReactNode;
  /** 所感の枠も縮小するか（W-03 は入力欄なので false） */
  fitNote?: boolean;
}

export function FittedSheet({ week, tone, watermark = false, interactive, goalSlot, reflectionSlot, fitNote = true }: Props) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLDivElement>(null);
  const [bodyIdx, setBodyIdx] = useState(0);
  const [noteIdx, setNoteIdx] = useState(0);
  // サーバー描画では null、ブラウザでは document.body（Portal の置き場所）
  const host = useSyncExternalStore(subscribeNone, () => document.body, () => null);
  const sig = signature(week);

  useLayoutEffect(() => {
    if (!host) return;
    const run = () => {
      if (bodyRef.current) setBodyIdx(fitIndex(bodyRef.current));
      if (fitNote && noteRef.current) setNoteIdx(fitIndex(noteRef.current));
    };
    run();
    // Web フォントの読み込みで文字幅が変わることがあるので、読み込み後にも測り直す
    let alive = true;
    document.fonts?.ready.then(() => {
      if (alive) run();
    });
    return () => {
      alive = false;
    };
  }, [sig, fitNote, host]);

  return (
    <>
      {host &&
        createPortal(
          <div className="rp-no-print pointer-events-none fixed left-[-10000px] top-0 invisible" aria-hidden="true">
            <Sheet tone={tone} week={week} bodyRef={bodyRef} noteRef={noteRef} />
          </div>,
          host,
        )}
      <Sheet
        tone={tone}
        watermark={watermark}
        week={week}
        bodyPt={FIT_STEPS[bodyIdx]}
        notePt={FIT_STEPS[noteIdx]}
        interactive={interactive}
        goalSlot={goalSlot}
        reflectionSlot={reflectionSlot}
      />
    </>
  );
}
