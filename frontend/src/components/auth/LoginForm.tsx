"use client";

/**
 * 【新規作成】frontend/src/components/auth/LoginForm.tsx
 * W-01 ログイン画面のフォーム（設計書 F-02）。
 * - 必須（空欄）だけを画面で検査し、API（ここではモック）は呼ばない。
 * - メッセージは、フォームの上のメッセージ欄に1件だけ出す（認証失敗・24時間ロック・セッション切れ・ログアウト後）。
 * - 成功したらメイン画面へ遷移する（常にメイン画面。戻り先は持たない）。
 * モックの挙動: fail@example.com は認証失敗（422）、locked@example.com は24時間ロック（429）、それ以外は成功。
 */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/AppStore";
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
    await new Promise((r) => setTimeout(r, 450)); // モックの通信待ち
    const mail = email.trim().toLowerCase();
    if (mail === "locked@example.com") {
      setBusy(false);
      setMsg({ kind: "warn", text: "ログインに5回失敗したため、24時間ログインできません。時間をおいてからやり直してください。" });
      return;
    }
    if (mail === "fail@example.com") {
      setBusy(false);
      setPassword("");
      setMsg({ kind: "error", text: "メールアドレスまたはパスワードが正しくありません。" });
      pwRef.current?.querySelector("input")?.focus();
      return;
    }
    login(mail);
    router.push("/");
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
      <p className="mt-5 text-center text-xs text-muted">
        アカウントをお持ちでない方は{" "}
        <Link href="/register" className="whitespace-nowrap font-bold text-brand-700 underline underline-offset-2">新規登録はこちら</Link>
      </p>
    </AuthShell>
  );
}
