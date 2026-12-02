"use client";

/**
 * 【新規作成】frontend/src/components/auth/ForgotPasswordForm.tsx
 * W-07 パスワード再設定画面のフォーム（設計書 F-02「パスワードの再設定」。API: A-07）。
 * メールを送らない版: メールアドレスと登録ユーザー名の両方が一致したときだけ、新しいパスワードに更新する。
 * - 入力: メールアドレス、登録ユーザー名、新しいパスワード（8 文字以上）、新しいパスワード（確認用）。
 * - 不一致・存在しないは、どちらも同じ「入力内容が一致しません。」（存在の有無を漏らさない）。1 分に 5 回まで（429）。
 * - 成功したら W-01 へ戻し、完了メッセージを出す（自動ではログインしない）。ログインの失敗回数とロックも解除される。
 * - デザインは W-01・W-02 と同じ（AuthShell・Field）。
 * 本人確認の弱さ（ユーザー名は秘密ではない）は設計書に明記している。商用公開時は、メールのリンク方式に置き換える。
 */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, NETWORK_ERROR_MESSAGE, apiFetch } from "@/lib/api";
import { PASSWORD_HINT, validatePassword } from "@/lib/passwordPolicy";
import { useRedirectIfAuthed } from "@/components/common/useAuthGuard";
import { AuthShell, Banner, Checking, Field, PasswordInput, SubmitButton, inputClass } from "./AuthParts";

type Key = "email" | "name" | "password" | "confirm";
type Errors = Partial<Record<Key, string>>;

/** 1 つの項目の検査（画面側。サーバーでも同じ条件で検査する）。 */
function validate(k: Key, v: Record<Key, string>): string | undefined {
  switch (k) {
    case "email":
      return v.email.trim() ? undefined : "メールアドレスは必須項目です。";
    case "name":
      return v.name.trim() ? undefined : "ユーザー名は必須項目です。";
    case "password":
      return validatePassword(v.password, { email: v.email.trim().toLowerCase(), name: v.name }, "新しいパスワード");
    case "confirm":
      if (!v.confirm) return "新しいパスワード（確認用）は必須項目です。";
      return v.confirm === v.password ? undefined : "新しいパスワード（確認用）が新しいパスワードと一致しません。";
  }
}

export function ForgotPasswordForm() {
  const { checking } = useRedirectIfAuthed();
  const router = useRouter();
  const [v, setV] = useState<Record<Key, string>>({ email: "", name: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  // PC（md 以上）は、メールアドレス欄に自動でフォーカスする。スマホはキーボードが勝手に開かないよう、しない
  useEffect(() => {
    if (!checking && window.matchMedia("(min-width: 768px)").matches) emailRef.current?.focus();
  }, [checking]);

  if (checking) return <Checking />;

  const set = (k: Key, val: string) => {
    const next = { ...v, [k]: val };
    setV(next);
    // 直すとすぐエラーが消える。確認用に入力があるときにパスワードを変えたら、一致も検査し直す
    setErrors((e) => {
      const copy = { ...e };
      if (copy[k] && !validate(k, next)) delete copy[k];
      // メールやユーザー名を直したとき、「同じパスワードは使えません」のエラーも、直ればすぐ消える
      if ((k === "name" || k === "email") && copy.password && !validate("password", next)) delete copy.password;
      if (k === "password" && next.confirm) {
        const c = validate("confirm", next);
        if (c) copy.confirm = c;
        else delete copy.confirm;
      }
      return copy;
    });
  };
  const blur = (k: Key) => setErrors((e) => ({ ...e, [k]: validate(k, v) }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    (["email", "name", "password", "confirm"] as Key[]).forEach((k) => {
      const m = validate(k, v);
      if (m) next[k] = m;
    });
    setErrors(next);
    setMsg(null);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await apiFetch<null>("/api/v1/password/reset", {
        method: "POST",
        body: {
          email: v.email.trim().toLowerCase(),
          name: v.name.trim(),
          password: v.password,
          password_confirmation: v.confirm,
        },
      });
      router.push("/login?password_reset=1");
    } catch (err) {
      setBusy(false);
      const e = err instanceof ApiError ? err : new ApiError(0, NETWORK_ERROR_MESSAGE);
      if (e.status === 422) {
        const first = (k: string) => e.errors[k]?.[0];
        setErrors({ email: first("email"), name: first("name"), password: first("password"), confirm: first("password_confirmation") });
        setMsg("入力内容を確認してください。（パスワードは入力し直してください）");
        setV((x) => ({ ...x, password: "", confirm: "" }));
      } else if (e.status === 429) {
        setMsg("試行が多すぎます。1分ほど待ってから、もう一度お試しください。");
      } else if (e.status === 403) {
        // すでにログイン済み（別のタブなど）。起動時の A-04 の確認でメイン画面へ進めるため、意図して再読み込みする
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
      } else {
        setMsg(e.isNetwork ? NETWORK_ERROR_MESSAGE : "サーバーでエラーが発生しました。しばらくしてからやり直してください。");
      }
    }
  };

  return (
    <AuthShell title="パスワードの再設定">
      <p className="mb-4 text-xs leading-relaxed text-muted">
        登録したメールアドレスとユーザー名を入力して、新しいパスワードを決めます。メールは送りません。
      </p>
      <form onSubmit={submit} noValidate>
        {msg && <Banner kind="error">{msg}</Banner>}
        <Field label="メールアドレス" error={errors.email}>
          {({ id, describedBy, invalid }) => (
            <input id={id} ref={emailRef} name="email" type="email" inputMode="email" autoComplete="username" value={v.email}
              aria-describedby={describedBy} aria-invalid={invalid || undefined}
              onChange={(e) => set("email", e.target.value)} onBlur={() => blur("email")} className={inputClass(invalid)} />
          )}
        </Field>
        <Field label="ユーザー名" error={errors.name} hint="登録したときの名前（画面に表示される名前）です">
          {({ id, describedBy, invalid }) => (
            <input id={id} name="name" type="text" autoComplete="off" value={v.name}
              aria-describedby={describedBy} aria-invalid={invalid || undefined}
              onChange={(e) => set("name", e.target.value)} onBlur={() => blur("name")} className={inputClass(invalid)} />
          )}
        </Field>
        <Field label="新しいパスワード" error={errors.password} hint={PASSWORD_HINT}>
          {({ id, describedBy, invalid }) => (
            <PasswordInput id={id} name="password" describedBy={describedBy} invalid={invalid} value={v.password}
              onChange={(x) => set("password", x)} onBlur={() => blur("password")} autoComplete="new-password" />
          )}
        </Field>
        <Field label="新しいパスワード（確認用）" error={errors.confirm}>
          {({ id, describedBy, invalid }) => (
            <PasswordInput id={id} name="password_confirmation" describedBy={describedBy} invalid={invalid} value={v.confirm}
              onChange={(x) => set("confirm", x)} onBlur={() => blur("confirm")} autoComplete="new-password" />
          )}
        </Field>
        <SubmitButton busy={busy} busyLabel="再設定しています…">パスワードを再設定する</SubmitButton>
        {busy && <p className="mt-2 text-center text-xs text-muted" role="status">接続中…</p>}
      </form>
      <p className="mt-5 text-center text-xs text-muted">
        <Link href="/login" className="whitespace-nowrap font-bold text-brand-700 underline underline-offset-2">ログインに戻る</Link>
      </p>
    </AuthShell>
  );
}
