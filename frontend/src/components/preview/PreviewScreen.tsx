"use client";

/**
 * 【新規作成】frontend/src/components/preview/PreviewScreen.tsx
 * W-05 PDFプレビュー画面（/preview?date=YYYY-MM-DD。設計書 F-07・F-08）。
 * - プレビュー（A4 横向き1ページの記録表）は、アクティベーションの有無に関係なく、全員が見られる
 *   （スマホのズーム操作や、W-06 から案内するグラフの確認も全員ができる）。
 * - 未アクティベーション（has_premium_access が false）: シート中央に斜め・半透明の大きな「SAMPLE」の透かしを重ねる
 *   （操作を邪魔しない。印刷でも消さない＝ブラウザメニューや Ctrl+P で印刷しても、SAMPLE がそのまま印刷される）。
 *   印刷ボタンは「🔒 印刷（PDFとして保存）」で、押すとアクティベーション・モーダル（招待コード入力・決済準備中）を開く。
 * - アクティベーション済み: 透かしなし。印刷ボタンで、そのまま印刷ダイアログを開く。
 * - 上の帯（印刷されない）: 戻る、週の移動（今日を含む週まで）、カレンダー、確定済みの表示、バージョン、印刷ボタン。
 * - 1ページ厳守: シートは用紙どおりの寸法（277mm × 194mm）。日記・食事の枠と所感の枠は、あふれる場合だけ
 *   文字サイズを 9pt から 6pt まで 0.5pt ずつ下げる（描画後に高さを測って判定。画面と印刷で同じ結果）。
 * - 利用者情報（has_premium_access）は、開いたときと画面に戻ったときに取り直す（スマホで有効化した結果を、開いたままの PC に反映するため）。
 * - 画面の縮小は表示だけで、印刷では解除する。スマホは幅に合わせて縮小し、ズームボタンで拡大できる。
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/AppStore";
import { useRequireAuth } from "@/components/common/useAuthGuard";
import { useWeekNav } from "@/components/common/useWeekNav";
import { PX_PER_MM, SHEET_H_PX, SHEET_W_PX, useFitScale } from "@/components/common/useFitScale";
import { CalendarModal } from "@/components/common/CalendarModal";
import { VersionLabel } from "@/components/common/VersionLabel";
import { Checking } from "@/components/auth/AuthParts";
import { useWeekLoad, weekLoadScreen } from "@/components/common/WeekGate";
import { FittedSheet, signature } from "@/components/sheet/FittedSheet";
import { ActivationModal } from "./ActivationModal";
import { usePinchZoom } from "./usePinchZoom";
import { PrintProbe } from "./PrintProbe";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Snackbar } from "@/components/common/Snackbar";
import { addDays, md, mdWithWeekday } from "@/lib/date";
import { markFromPreview } from "@/lib/fromPreview";

export function PreviewScreen() {
  const { allowed, user } = useRequireAuth();
  const params = useSearchParams();
  const { today, refreshUser, notify } = useAppStore();
  const [picked, setPicked] = useState<string | null>(null);
  const [calendar, setCalendar] = useState(false);
  const [activating, setActivating] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [needSafari, setNeedSafari] = useState(false);
  const pinch = usePinchZoom(zoom, setZoom);
  const q = params.get("date");
  const date = picked ?? (q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : today);
  const target = date > addDays(today, 7) ? today : date;
  const nav = useWeekNav(target);
  const load = useWeekLoad(target, true); // 印刷前に、いつも最新の記録を取り直す（R-01）
  const { week } = nav;
  const premium = user?.has_premium_access ?? false;
  // ほかの端末（スマホなど）でアクティベーションした結果を反映するため、開いたときと、画面に戻ったときに利用者情報を取り直す
  useEffect(() => {
    void refreshUser();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshUser();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [refreshUser]);
  // Android の端末では、印刷（縦の用紙）のとき記録表を回して収める（globals.css の data-android）
  useEffect(() => {
    if (!/Android/i.test(navigator.userAgent)) return;
    document.documentElement.dataset.android = "1";
    // Android の Chrome は、ページの割り付けに @page の向き（横）を使い、それを縦の紙に載せる。
    // 横向きのページの高さは縦の紙の半分なので、回した記録表が半分で切れて 2 ページになる。
    // Android の端末のときだけ、@page も縦向きにする（globals.css の @page 横向きより後に置いて上書き）
    const style = document.createElement("style");
    style.textContent = "@page { size: A4 portrait; margin: 0; }";
    document.head.appendChild(style);
    return () => {
      delete document.documentElement.dataset.android;
      style.remove();
    };
  }, []);
  const [fitRef, fitScale] = useFitScale(true, 0.2, 1.6, 36); // 36px: 下の注意書きの分
  const [fitMobileRef, fitMobileScale] = useFitScale(false);
  const sig = useMemo(() => signature(week), [week]);

  if (!allowed) return <Checking />;
  if (load.state !== "ready") return weekLoadScreen(load);

  const goWeek = (d: string) => setPicked(d);
  const canNext = nav.canNextWeek;
  /** 印刷。未アクティベーションなら、印刷せずにアクティベーション・モーダルを開く。 */
  const printNow = () => {
    if (!premium) {
      setActivating(true);
      return;
    }
    // iPhone のホーム画面のアプリ（全画面表示）では、印刷を呼び出せない。Safari で開くよう案内する
    if ((navigator as Navigator & { standalone?: boolean }).standalone === true) {
      setNeedSafari(true);
      return;
    }
    const prev = document.title;
    document.title = `RePace_${week.start_date}_週`;
    window.print();
    document.title = prev;
  };

  return (
    <div className="rp-print-page flex min-h-dvh touch-pan-x touch-pan-y flex-col bg-gray-200">
      {/* 上の帯（印刷されない） */}
      <div className="rp-no-print sticky top-0 z-30 border-b border-line bg-surface">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2">
          <Link href={`/?date=${week.start_date}`} onClick={markFromPreview} className="flex min-h-11 items-center rounded-lg border border-gray-400 px-3 text-sm hover:bg-brand-50">‹ 戻る<span className="hidden md:inline">（記録へ）</span></Link>
          <button type="button" aria-label="前の週" onClick={() => { void nav.prevWeekStart().then(goWeek); }} className="min-h-11 min-w-11 rounded-lg border border-gray-400 text-lg hover:bg-brand-50">‹</button>
          <button type="button" aria-label="週を選ぶ（カレンダー）" onClick={() => setCalendar(true)} className="min-h-11 rounded-lg border border-brand-200 bg-brand-50 px-3 text-sm font-bold">
            <span className="hidden md:inline">{mdWithWeekday(week.start_date)} 〜 {mdWithWeekday(week.end_date)}</span>
            <span className="md:hidden">{md(week.start_date)}〜{md(week.end_date)}</span>
          </button>
          <button type="button" aria-label="次の週" disabled={!canNext} onClick={() => goWeek(nav.nextWeekDate)} className="min-h-11 min-w-11 rounded-lg border border-gray-400 text-lg hover:bg-brand-50 disabled:opacity-30">›</button>
          {week.is_confirmed && (
            <span className="hidden rounded-xl bg-gray-100 px-3 py-2 text-sm text-muted md:inline">確定済み（{week.confirmed_at?.slice(0, 10).replaceAll("-", "/")}）</span>
          )}
          <span className="ml-auto flex items-center gap-2">
            <VersionLabel />
            <button
              type="button"
              onClick={printNow}
              aria-label={premium ? "印刷（PDFとして保存）" : "印刷（PDFとして保存）。有効化が必要です"}
              className="min-h-11 rounded-xl bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700"
            >
              {!premium && <span aria-hidden="true">🔒 </span>}印刷<span className="hidden md:inline">（PDFとして保存）</span>
            </button>
          </span>
        </div>
      </div>

      <>
          {/* PC: 幅と高さに収めて中央に表示 */}
          <div ref={fitRef} className="rp-print-frame hidden flex-1 items-start justify-center overflow-auto p-3 md:flex">
            <div style={{ width: SHEET_W_PX * fitScale, height: SHEET_H_PX * fitScale }} className="rp-print-wrap shrink-0 shadow-xl">
              <div className="rp-print-root origin-top-left" style={{ transform: `scale(${fitScale})`, width: `${277 * PX_PER_MM}px` }}>
                <FittedSheet key={sig} week={week} watermark={!premium} />
              </div>
            </div>
          </div>
          {/* スマホ: 幅に合わせて縮小。ズームボタンとピンチで拡大 */}
          <div className="rp-print-frame flex flex-1 flex-col md:hidden">
            <div ref={fitMobileRef} {...pinch} className="rp-print-frame overflow-auto p-2" style={{ maxHeight: "calc(100dvh - 190px)" }}>
              <div style={{ width: SHEET_W_PX * fitMobileScale * zoom, height: SHEET_H_PX * fitMobileScale * zoom }} className="rp-print-wrap shrink-0 shadow-lg">
                <div className="rp-print-root origin-top-left" style={{ transform: `scale(${fitMobileScale * zoom})`, width: `${277 * PX_PER_MM}px` }}>
                  <FittedSheet key={`m-${sig}`} week={week} watermark={!premium} />
                </div>
              </div>
            </div>
            <p className="rp-no-print px-3 pt-1 text-center text-xs text-muted">紙1枚の全体（横幅にぴったり）。ピンチやボタンで拡大できます。</p>
            <p className="rp-no-print px-3 pt-1 text-center text-xs text-muted">iPhone で PDF に保存するには、印刷の画面で、プレビューを2本指で広げてから、共有ボタンの「ファイルに保存」を選びます。</p>
            <p className="rp-no-print px-3 pt-1 text-center text-xs text-muted">iPhone の Safari で、2回目の印刷のときに「自動的に印刷することは禁止されています」と出たら、「許可」を押してください（Safari の仕様です）。</p>
            <div className="rp-no-print fixed bottom-4 right-3 z-30 flex gap-2">
              {[{ l: "−", f: () => setZoom((z) => Math.max(1, z - 0.5)), a: "縮小" }, { l: "＋", f: () => setZoom((z) => Math.min(4, z + 0.5)), a: "拡大" }, { l: "全体", f: () => setZoom(1), a: "全体表示に戻す" }].map((b) => (
                <button key={b.l} type="button" aria-label={b.a} onClick={b.f} className="min-h-11 min-w-11 rounded-xl border border-gray-400 bg-surface px-3 text-sm font-bold shadow">{b.l}</button>
              ))}
            </div>
          </div>
          <p className="rp-no-print hidden px-3 pb-2 text-center text-xs text-muted md:block">
            印刷ダイアログで「用紙サイズ: A4」「向き: 横」「余白: なし／標準」「背景のグラフィック: オン」を確認してください。（画面のみ。印刷されません）
          </p>
      </>

      <ConfirmDialog
        open={needSafari}
        title="Safari で開いてください"
        message="ホーム画面のアプリでは、印刷（PDF として保存）を使えません（iPhone の仕様です）。Safari でこのページを開いて、印刷してください。Safari では、もう一度ログインが必要です。"
        confirmLabel="このページの URL をコピー"
        cancelLabel="閉じる"
        onConfirm={() => {
          setNeedSafari(false);
          void navigator.clipboard?.writeText(window.location.href).then(() => notify("URL をコピーしました。Safari に貼り付けて開いてください")).catch(() => notify("コピーできませんでした", "error"));
        }}
        onCancel={() => setNeedSafari(false)}
      />
      {params.get("printdebug") === "1" && <PrintProbe />}
      <ActivationModal open={activating} onClose={() => setActivating(false)} />
      <Snackbar />
      <CalendarModal
        open={calendar}
        selected={week.start_date}
        max={nav.maxDate}
        onSelect={(d) => { setCalendar(false); goWeek(d); }}
        onClose={() => setCalendar(false)}
      />
    </div>
  );
}
