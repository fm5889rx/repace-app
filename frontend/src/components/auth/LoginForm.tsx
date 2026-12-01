"use client";

/**
 * 【新規作成】frontend/src/components/auth/LoginForm.tsx
 * W-01 ログイン画面のフォーム（設計書 F-02）。
 * - 必須（空欄）だけを画面で検査し、API（A-02。本物の API につながっている）は呼ばない。
 * - メッセージは、フォームの上のメッセージ欄に1件だけ出す（認証失敗・24時間ロック・セッション切れ・ログアウト後・パスワード再設定の完了）。
 * - ログインボタンの下に「パスワードをお忘れの方はこちら」（W-07 へ。Ver.1.1.0）。
 * - 成功したらメイン画面へ遷移する（常にメイン画面。戻り先は持たない）。
 * エラー: 422 は認証失敗の共通文言、429 は24時間ロック、403 はログイン済み（メイン画面へ）、通信失敗は設計書 3.4 の文言。
 */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ManualLink } from "@/components/common/ManualLink";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/AppStore";
import { ApiError, NETWORK_ERROR_MESSAGE } from "@/lib/api";
import { AuthShell, Banner, Checking, Field, PasswordInput, SubmitButton, inputClass } from "./AuthParts";
import { useRedirectIfAuthed } from "@/components/common/useAuthGuard";

type Msg = { kind: "error" | "warn" | "info"; text: string } | null;

export function LoginForm() {
  const { checking } = useRedirectIfAuthed();
  const { login } = useAppStore();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  const [sentMsg, setMsg] = useState<Msg>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const pwRef = useRef<HTMLDivElement>(null);

  // 初期メッセージ（セッション切れ・ログアウト後）。送信後は、送信の結果のメッセージに置き換わる
  const initialMsg: Msg = params.get("expired")
    ? { kind: "info", text: "ログインの有効期限が切れました。もう一度ログインしてください。" }
    : params.get("logged_out")
      ? { kind: "info", text: "ログアウトしました。" }
      : params.get("password_reset")
        ? { kind: "info", text: "パスワードを再設定しました。新しいパスワードでログインしてください。" }
        : null;
  const [sent, setSent] = useState(false);
  const msg = sent ? sentMsg : initialMsg;

  // PC（md 以上）は、メールアドレス欄に自動でフォーカスする。スマホはキーボードが勝手に開かないよう、しない
  useEffect(() => {
    if (!checking && window.matchMedia("(min-width: 768px)").matches) emailRef.current?.focus();
  }, [checking]);

  if (checking) return <Checking />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!email.trim()) next.email = "メールアドレスは必須項目です。";
    if (!password) next.password = "パスワードは必須項目です。";
    setErrors(next);
    if (next.email || next.password) return;
    setSent(true);
    setMsg(null);
    setBusy(true);
    try {
      await login(email.trim().toLowerCase(), password);
      router.push("/");
    } catch (err) {
      setBusy(false);
      const e = err instanceof ApiError ? err : new ApiError(0, NETWORK_ERROR_MESSAGE);
      if (e.status === 429) {
        setMsg({ kind: "warn", text: e.message });
      } else if (e.status === 422) {
        setPassword("");
        setMsg({ kind: "error", text: e.errors.email?.[0] ?? e.message });
        pwRef.current?.querySelector("input")?.focus();
      } else if (e.status === 403) {
        // すでにログイン済み（別のタブなど）。メイン画面へ（A-04 の確認は、画面を開き直したときに行う）
        // 画面の状態を作り直し、起動時の A-04 の確認でメイン画面へ進めるため、意図して再読み込みする
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
      } else {
        setMsg({ kind: "error", text: e.isNetwork ? NETWORK_ERROR_MESSAGE : "サーバーでエラーが発生しました。しばらくしてからやり直してください。" });
      }
    }
  };

  return (
    <AuthShell title="ログイン">
      <form onSubmit={submit} noValidate>
        {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}
        <Field label="メールアドレス" error={errors.email}>
          {({ id, describedBy, invalid }) => (
            <input
              id={id}
              ref={emailRef}
              name="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              value={email}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass(invalid)}
            />
          )}
        </Field>
        <div ref={pwRef}>
          <Field label="パスワード" error={errors.password}>
            {({ id, describedBy, invalid }) => (
              <PasswordInput id={id} name="password" describedBy={describedBy} invalid={invalid} value={password} onChange={setPassword} autoComplete="current-password" />
            )}
          </Field>
        </div>
        <SubmitButton busy={busy} busyLabel="ログインしています…">ログイン</SubmitButton>
        {busy && <p className="mt-2 text-center text-xs text-muted" role="status">接続中…</p>}
      </form>
      <p className="mt-4 text-center text-xs">
        <Link href="/forgot-password" className="whitespace-nowrap font-bold text-brand-700 underline underline-offset-2">パスワードをお忘れの方はこちら</Link>
      </p>
      <p className="mt-3 text-center text-xs text-muted">
        アカウントをお持ちでない方は{" "}
        <Link href="/register" className="whitespace-nowrap font-bold text-brand-700 underline underline-offset-2">新規登録はこちら</Link>
      </p>
      <p className="mt-3 text-center text-xs">
        <ManualLink className="whitespace-nowrap font-bold text-brand-700 underline underline-offset-2">
          <span aria-hidden="true">📖 </span>はじめての方へ（かんたん操作ガイド）
        </ManualLink>
      </p>
    </AuthShell>
  );
}
