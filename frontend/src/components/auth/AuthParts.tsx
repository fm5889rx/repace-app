"use client";

/**
 * 【新規作成】frontend/src/components/auth/AuthParts.tsx
 * W-01（ログイン）・W-02（ユーザー登録）で共通に使う部品。
 * - AuthShell: 画面中央に1枚のカード（幅は最大400px。スマホは左右16pxの余白）
 * - Field: 常時表示のラベル、補足、エラー（aria-describedby で欄に結び付ける）
 * - PasswordInput: 欄の右端に目のアイコン（表示／非表示の切り替え。44px 四方以上）
 * - Banner: メッセージ欄（色だけに頼らず文言を必ず併記）
 */
import { useEffect, useId, useState } from "react";

/** 中央のカード。上の帯・メニューは置かない（未ログインのため）。 */
export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-brand-50 to-paper px-4 py-8">
      <div className="w-full max-w-[400px] rounded-2xl border border-line-soft bg-surface px-5 py-7 shadow-sm sm:px-7">
        <div className="mb-1 text-center text-2xl font-bold tracking-wide text-brand-700">RePace</div>
        <h1 className="mb-5 text-center text-base font-bold text-ink">{title}</h1>
        {children}
      </div>
    </main>
  );
}

interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
  children: (p: { id: string; describedBy: string | undefined; invalid: boolean }) => React.ReactNode;
}

/** ラベルつきの入力欄。エラーのときは、補足の代わりにエラー文を同じ位置に出す。 */
export function Field({ label, error, hint, children }: FieldProps) {
  const id = useId();
  const msgId = `${id}-msg`;
  const has = Boolean(error || hint);
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1 block text-sm font-bold text-ink">{label}</label>
      {children({ id, describedBy: has ? msgId : undefined, invalid: Boolean(error) })}
      {error ? (
        <p id={msgId} className="mt-1 text-xs font-medium text-danger">{error}</p>
      ) : hint ? (
        <p id={msgId} className="mt-1 text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

/** 入力欄の共通の見た目。 */
export function inputClass(invalid: boolean): string {
  return `min-h-11 w-full rounded-xl border bg-surface px-3 text-base text-ink placeholder:text-gray-400 ${
    invalid ? "border-danger ring-1 ring-danger" : "border-line focus:border-brand-500"
  }`;
}

interface PwProps {
  id: string;
  describedBy?: string;
  invalid: boolean;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  autoComplete: "current-password" | "new-password";
  name: string;
}

/** 目のアイコンで表示／非表示を切り替えるパスワード欄。 */
export function PasswordInput({ id, describedBy, invalid, value, onChange, onBlur, autoComplete, name }: PwProps) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={shown ? "text" : "password"}
        value={value}
        autoComplete={autoComplete}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        className={`${inputClass(invalid)} pr-12`}
      />
      <button
        type="button"
        aria-label={shown ? "パスワードを隠す" : "パスワードを表示"}
        aria-pressed={shown}
        onClick={() => setShown((s) => !s)}
        className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-muted hover:text-brand-700"
      >
        {shown ? (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        ) : (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M3 3l18 18" />
            <path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a10 10 0 0 0 4.2-.9" />
            <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
          </svg>
        )}
      </button>
    </div>
  );
}

type BannerKind = "error" | "warn" | "info";

/** メッセージ欄（role="alert"）。種別ごとの色に、文言を必ず添える。 */
export function Banner({ kind, children }: { kind: BannerKind; children: React.ReactNode }) {
  const cls =
    kind === "error"
      ? "border-red-300 bg-red-50 text-red-800"
      : kind === "warn"
        ? "border-yellow-300 bg-yellow-50 text-yellow-900"
        : "border-blue-200 bg-blue-50 text-blue-900";
  return (
    <div role="alert" className={`mb-4 rounded-xl border px-3 py-2 text-sm leading-relaxed ${cls}`}>
      {children}
    </div>
  );
}

/**
 * 確認中・読み込み中の表示。Render のコールドスタートで待たされるときのために、
 * 1秒を超えたら「接続中…」、3秒を超えたら経過秒数つきの「サーバーを起動しています…」に変える。
 */
export function Checking({ label = "確認中…" }: { label?: string }) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const t = setInterval(() => setSec(Math.floor((Date.now() - t0) / 1000)), 500);
    return () => clearInterval(t);
  }, []);
  const text = sec >= 3 ? `サーバーを起動しています…（${sec}秒）` : sec >= 1 ? "接続中…" : label;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 bg-paper px-6 text-center text-sm text-muted" role="status">
      <span>{text}</span>
      {sec >= 3 && <span className="text-xs">無料のサーバーを使っているため、最初の1回は1分ほどかかることがあります。そのままお待ちください。</span>}
    </main>
  );
}

/** 送信ボタン。送信中は無効にして文言を変える。 */
export function SubmitButton({ busy, busyLabel, children }: { busy: boolean; busyLabel: string; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="mt-1 min-h-12 w-full rounded-xl bg-brand-600 px-4 text-base font-bold text-white shadow-sm hover:bg-brand-700 disabled:bg-brand-500/60"
    >
      {busy ? busyLabel : children}
    </button>
  );
}
