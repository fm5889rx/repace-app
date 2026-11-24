"use client";

/**
 * 【新規作成】frontend/src/components/memo/DoctorMemoModal.tsx
 * 診察メモ（F-12）のモーダル。診察で主治医に聞きたいことをメモし、待合室でスマホから見返す。
 * W-06 の「☰ メニュー」と W-03 の上の帯から開く。印刷用紙（W-05）には載せない、本人だけのメモ。
 * 500文字以内。「保存する」で保存し、閉じる。上限を超えたら赤字で知らせて保存しない（食事・日記と同じ作法）。
 * 入力欄の上に、定型フレーズのチップ（今日の日付と、相談したいことの文）を並べる。タップで入力欄の末尾に追記する
 * （すでに文字があれば改行を 1 つ挟む。500 文字を超えるときは追加しない。Ver.1.1.0・Q-125）。
 */
import { useEffect, useRef, useState } from "react";
import { useAppStore } from "@/store/AppStore";
import { CountLabel } from "@/components/common/LimitedField";
import { DOCTOR_MEMO_LIMIT, countChars } from "@/lib/chars";

/** 定型フレーズのチップ（診断や服薬の指示にならない、本人が相談したいこととして書く）。 */
const PHRASES = [
  "・睡眠リズム（寝つき・中途覚醒）について相談したい",
  "・日中の眠気やだるさが強い日があった",
  "・気分の落ち込みや不安感が強くなる時間帯がある",
  "・お薬の効き方や副作用について確認したい",
  "・今後の復職（リワーク）の進め方を相談したい",
];

/** チップの見出し（長い文は、先頭の「・」を除いて短く見せる）。 */
const chipLabel = (p: string) => p.replace(/^・/, "");

interface Props {
  open: boolean;
  onClose: () => void;
}

export function DoctorMemoModal({ open, onClose }: Props) {
  if (!open) return null;
  return <Inner onClose={onClose} />;
}

function Inner({ onClose }: { onClose: () => void }) {
  const { user, saveDoctorMemo, notify, today } = useAppStore();
  const saved = user?.doctor_memo ?? "";
  const [text, setText] = useState(saved);
  const ref = useRef<HTMLTextAreaElement>(null);
  const count = countChars(text);
  const over = count > DOCTOR_MEMO_LIMIT;
  const changed = text !== saved;

  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  /** チップの文を末尾に追記する。文字があれば改行を挟む。上限を超えるときは追加しない。 */
  const insert = (phrase: string) => {
    const next = text === "" ? phrase : `${text}${text.endsWith("\n") ? "" : "\n"}${phrase}`;
    if (countChars(next) > DOCTOR_MEMO_LIMIT) {
      notify("500文字を超えるため、追加できません", "error");
      return;
    }
    setText(next);
    // 追記したあと、入力欄の末尾にカーソルを置く
    window.requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.length, next.length);
      el.scrollTop = el.scrollHeight;
    });
  };
  const dateChip = `【${today.slice(5, 7)}/${today.slice(8, 10)}】`;

  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (over || busy) return;
    setBusy(true);
    const ok = await saveDoctorMemo(text); // A-06。失敗はストアがスナックバーで知らせる
    setBusy(false);
    if (ok) {
      notify("診察メモを保存しました");
      onClose();
    }
  };

  return (
    <div className="rp-no-print fixed inset-0 z-[95] flex items-end justify-center bg-black/40 px-0 sm:items-center sm:px-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="doctor-memo-title"
        className="w-full max-w-md rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="doctor-memo-title" className="text-base font-bold text-ink">診察メモ</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">次の診察で、先生に聞きたいことや相談したいことを書いておけます。あなただけのメモで、印刷用紙には載りません。</p>
        {/* 定型フレーズ（タップで末尾に追記。onMouseDown でフォーカスを外さず、スマホのキーボードを閉じさせない） */}
        <div className="mt-3 flex flex-wrap gap-2" aria-label="定型フレーズ">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insert(dateChip)}
            className="min-h-11 rounded-full border border-brand-600 bg-brand-50 px-3 text-sm font-bold text-brand-700 hover:bg-brand-100"
          >
            {dateChip}
          </button>
          {PHRASES.map((p) => (
            <button
              key={p}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insert(p)}
              className="min-h-11 rounded-full border border-line bg-surface px-3 text-left text-sm text-ink hover:bg-brand-50"
            >
              {chipLabel(p)}
            </button>
          ))}
        </div>
        <textarea
          ref={ref}
          aria-label="診察メモ"
          rows={8}
          value={text}
          placeholder={"例）\n・夜に目が覚めることが増えた\n・薬を飲むと午前中に眠くなる\n・復職の時期について相談したい"}
          onChange={(e) => setText(e.target.value)}
          className={`mt-2 w-full resize-none rounded-xl border-2 bg-surface px-3 py-2 text-base leading-6 outline-none ${over ? "border-red-500" : "border-line focus:border-brand-600"}`}
        />
        <div className="mt-1 flex items-center justify-between">
          <CountLabel count={count} limit={DOCTOR_MEMO_LIMIT} />
          {over && <span className="text-xs text-danger">文字数を減らすと保存できます</span>}
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={save}
            disabled={over || busy}
            className="min-h-11 rounded-xl border border-brand-600 bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700 disabled:border-gray-300 disabled:bg-gray-300 disabled:text-gray-500"
          >
            {busy ? "保存しています…" : "保存する"}
          </button>
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-line bg-surface px-4 text-sm text-ink hover:bg-brand-50">
            {changed ? "保存しないで閉じる" : "閉じる"}
          </button>
        </div>
      </div>
    </div>
  );
}
