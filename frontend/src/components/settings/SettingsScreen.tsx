"use client";

/**
 * 【新規作成】frontend/src/components/settings/SettingsScreen.tsx
 * W-04 設定画面（/settings）。週の開始曜日を、カレンダーで「週の開始日」を選んで設定する（F-09）。
 * - 上の帯: 「‹ 記録に戻る」「設定」「ログアウト」（スマホではログアウトをカードの下に置く）。
 * - カード: ログイン中のアカウント（読み取り専用）、現在の設定、予定されている変更、カレンダー、
 *   選んだ日の「【設定の確認】」（サーバーには送らず、その場で計算するプレビュー）、保存ボタン。
 * - 選べる最初の日（P）は S-02 の selectable_from。それより前の日付は無効表示。サーバーが 422 を返したら、
 *   カレンダーの下に赤枠で出し、選んだ日付は残す。
 * - 選んだが未保存のまま、記録に戻る・ログアウトするときは、確認ダイアログを出す（設計書 3.5）。
 */
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/AppStore";
import { ApiError } from "@/lib/api";
import { parseDate } from "@/lib/date";
import { previewWeekStart, rangeText, scheduledText, weekdayName, type WeekStartSettings } from "@/lib/weekStart";
import { CalendarGrid } from "@/components/common/CalendarGrid";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Snackbar } from "@/components/common/Snackbar";
import { VersionLabel } from "@/components/common/VersionLabel";

/** 「2026年 11月 7日」の形式。 */
function longDate(s: string): string {
  const d = parseDate(s);
  return `${d.getUTCFullYear()}年 ${d.getUTCMonth() + 1}月 ${d.getUTCDate()}日`;
}

export function SettingsScreen() {
  const router = useRouter();
  const { user, logout, fetchWeekStartSettings, saveWeekStart, notify } = useAppStore();
  const [settings, setSettings] = useState<WeekStartSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [logoutAsk, setLogoutAsk] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setSettings(await fetchWeekStartSettings());
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : "設定を読み込めませんでした。");
    }
  }, [fetchWeekStartSettings]);

  // 画面を開いたとき（と、保存後・再読み込みのとき）に、S-02 で現在の設定を取得する
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const unsaved = selected !== null;
  const guard = (a: () => void) => (unsaved ? setPending(() => a) : a());
  const preview = settings && selected ? previewWeekStart(selected, settings) : null;

  const onSelect = (d: string) => {
    setSelected(d);
    setError(null);
  };

  const onSave = async () => {
    if (!selected || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveWeekStart(selected);
      notify("保存しました");
      setSelected(null);
      await load();
    } catch (e) {
      // 選んだ日付は残す。確定済みの週を選んだ（422）場合は、最新の P で表示を直す
      setError(e instanceof ApiError ? e.message : "保存できませんでした。");
      if (e instanceof ApiError && e.status === 422) void load();
    } finally {
      setSaving(false);
    }
  };

  const logoutButton = (cls: string) => (
    <button type="button" onClick={() => guard(() => setLogoutAsk(true))} className={cls}>ログアウト</button>
  );

  return (
    <div className="min-h-dvh bg-paper">
      <header className="flex h-14 items-center gap-3 border-b border-line bg-surface px-3 sm:px-5">
        <button type="button" onClick={() => guard(() => router.push("/"))} className="min-h-11 rounded-xl border border-gray-400 px-4 text-sm hover:bg-brand-50">
          <span aria-hidden="true">‹ </span>記録に戻る
        </button>
        <h1 className="text-base font-bold">設定</h1>
        <div className="ml-auto flex items-center gap-3">
          <VersionLabel />
          {logoutButton("hidden min-h-11 rounded-xl border border-gray-400 px-5 text-sm hover:bg-brand-50 md:block")}
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-5 md:py-8">
        <div className="rounded-3xl border border-line bg-surface p-5 shadow-sm md:p-8">
          <p className="text-sm text-muted" data-testid="account">
            ログイン中: {user?.name}（{user?.email}）
          </p>

          <h2 className="mt-5 text-lg font-bold">週の開始日</h2>

          {loadError && (
            <div role="alert" className="mt-3 rounded-xl border border-red-500 bg-red-50 p-3 text-sm text-red-700">
              <p>{loadError}</p>
              <button type="button" onClick={() => void load()} className="mt-2 min-h-11 rounded-lg border border-red-400 bg-surface px-4 text-sm">もう一度読み込む</button>
            </div>
          )}
          {!settings && !loadError && <p className="mt-3 text-sm text-muted">読み込み中…</p>}

          {settings && (
            <>
              <p className="mt-3 rounded-xl border border-line bg-gray-50 px-4 py-3 text-sm" data-testid="current">
                現在: 毎週{weekdayName(settings.week_start_day)}が週の始まりです
              </p>
              {settings.scheduled && (
                <p className="mt-2 rounded-xl border border-amber-300 bg-warm-50 px-4 py-3 text-sm" data-testid="scheduled">
                  {scheduledText(settings.scheduled)}
                </p>
              )}

              <p className="mt-5 text-sm">
                カレンダーで、新しい週の開始日を選んでください（{parseDate(settings.selectable_from).getUTCMonth() + 1}/{parseDate(settings.selectable_from).getUTCDate()} より前は選べません）
              </p>

              <div className="mt-3 flex flex-col gap-4 md:flex-row md:items-start">
                <div className="w-full max-w-xs shrink-0 self-center rounded-2xl border border-line p-3 md:self-start">
                  <CalendarGrid key={settings.selectable_from} selected={selected} min={settings.selectable_from} onSelect={onSelect} />
                </div>

                <div aria-live="polite" className="min-h-24 flex-1 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-sm leading-relaxed" data-testid="preview">
                  {preview && selected ? (
                    <>
                      <p className="font-bold">【設定の確認】</p>
                      <p>選択した日：{longDate(selected)}</p>
                      {preview.cancelsScheduled && settings.scheduled ? (
                        <p className="mt-1">
                          現在と同じ{weekdayName(preview.newDay)}です。予定されている変更（{parseDate(settings.scheduled.effective_from).getUTCMonth() + 1}/{parseDate(settings.scheduled.effective_from).getUTCDate()} から{weekdayName(settings.scheduled.week_start_day)}）は取り消されます。
                        </p>
                      ) : preview.noChange ? (
                        <p className="mt-1">現在と同じ{weekdayName(preview.newDay)}です。変更はありません。</p>
                      ) : (
                        <>
                          <p className="mt-1"><span aria-hidden="true">📥 </span>この日以降、新しく作成される週は「{weekdayName(preview.newDay).replace("曜日", "曜日始まり")}」になります。</p>
                          {preview.shortWeek && (
                            <p>・{rangeText(preview.shortWeek.start, preview.shortWeek.end)} は{preview.shortWeek.days}日間の短い週になります。</p>
                          )}
                          <p>・すでに記録がある週は、今までの開始曜日のままです。</p>
                        </>
                      )}
                    </>
                  ) : (
                    <p className="text-muted">カレンダーで日付を選ぶと、ここに設定の確認が出ます。</p>
                  )}
                </div>
              </div>

              {error && (
                <p role="alert" className="mt-3 rounded-xl border border-red-500 bg-red-50 px-4 py-3 text-sm text-red-700" data-testid="error">
                  {error}
                </p>
              )}

              <div className="mt-5">
                <button
                  type="button"
                  disabled={!selected || saving}
                  onClick={() => void onSave()}
                  className="min-h-12 w-full rounded-xl bg-teal-deep px-8 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-40 md:w-60"
                >
                  {saving ? "保存中…" : "保存"}
                </button>
              </div>
            </>
          )}

          {logoutButton("mt-4 min-h-12 w-full rounded-xl border border-gray-400 text-sm hover:bg-brand-50 md:hidden")}
        </div>
      </main>

      <Snackbar />
      <ConfirmDialog
        open={pending !== null}
        title="入力した内容はまだ保存されていません。移動しますか？"
        confirmLabel="移動する"
        onConfirm={() => { const a = pending; setPending(null); setSelected(null); a?.(); }}
        onCancel={() => setPending(null)}
      />
      <ConfirmDialog
        open={logoutAsk}
        title="ログアウトしますか？"
        confirmLabel="ログアウト"
        danger
        onConfirm={() => { setLogoutAsk(false); void logout().then(() => router.replace("/login?logged_out=1")); }}
        onCancel={() => setLogoutAsk(false)}
      />
    </div>
  );
}
