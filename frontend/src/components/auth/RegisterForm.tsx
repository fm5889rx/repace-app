"use client";

/**
 * 【新規作成】frontend/src/components/auth/RegisterForm.tsx
 * W-02 ユーザー登録画面のフォーム（設計書 F-01）。ユーザー名・メールアドレス・パスワード・確認用の4項目。
 * 招待コード欄は置かない（アクティベーションは W-05 で行う）。
 * - 各欄を離れたときにその欄を検査し、送信時にすべてを検査する。直すとエラーはすぐ消える。
 * - パスワードの条件（8文字以上・英字と数字の両方・よく使われるものとメールやユーザー名と同じものは不可。lib/passwordPolicy.ts）は最初から常時表示する。2つのパスワード欄は別々に表示切替できる。
 * - ユーザー名は50文字以内（コードポイントで数える）。
 * 本物の API（A-01）につながっている。422 は項目ごとのエラーを各欄の下に出し、パスワード2欄を空にする。
 */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ManualLink } from "@/components/common/ManualLink";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/AppStore";
import { countChars } from "@/lib/chars";
import { PASSWORD_HINT, validatePassword } from "@/lib/passwordPolicy";
import { ApiError, NETWORK_ERROR_MESSAGE } from "@/lib/api";
import { AuthShell, Banner, Checking, Field, PasswordInput, SubmitButton, inputClass } from "./AuthParts";
import { useRedirectIfAuthed } from "@/components/common/useAuthGuard";

type Key = "name" | "email" | "password" | "confirm";
type Errors = Partial<Record<Key, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 1つの欄の検査（エラー文。問題なければ undefined）。 */
function validate(key: Key, v: { name: string; email: string; password: string; confirm: string }): string | undefined {
  if (key === "name") {
    const n = v.name.trim();
    if (!n) return "ユーザー名は必須項目です。";
    if (countChars(n) > 50) return "ユーザー名は50文字以内で入力してください。";
  }
  if (key === "email") {
    const e = v.email.trim();
    if (!e) return "メールアドレスは必須項目です。";
    if (!EMAIL_RE.test(e)) return "メールアドレスは正しい形式で入力してください。";
  }
  if (key === "password") {
    return validatePassword(v.password, { email: v.email, name: v.name });
  }
  if (key === "confirm") {
    if (!v.confirm) return "パスワード（確認用）は必須項目です。";
    if (v.confirm !== v.password) return "パスワード（確認用）がパスワードと一致しません。";
  }
  return undefined;
}

export function RegisterForm() {
  const { checking } = useRedirectIfAuthed();
  const { register } = useAppStore();
  const router = useRouter();
  const [v, setV] = useState({ name: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  // PC（md 以上）はユーザー名の欄に自動でフォーカスする（スマホはしない）
  useEffect(() => {
    if (!checking && window.matchMedia("(min-width: 768px)").matches) nameRef.current?.focus();
  }, [checking]);

  if (checking) return <Checking />;

  const set = (k: Key, val: string) => {
    const next = { ...v, [k]: val };
    setV(next);
    // 直すとすぐエラーが消える。確認用に入力がある状態でパスワードを変えたときは、一致も検査し直す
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
    const keys: Key[] = ["name", "email", "password", "confirm"];
    const next: Errors = {};
    keys.forEach((k) => {
      const m = validate(k, v);
      if (m) next[k] = m;
    });
    setErrors(next);
    setMsg(null);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await register({
        name: v.name.trim(),
        email: v.email.trim().toLowerCase(),
        password: v.password,
        password_confirmation: v.confirm,
      });
      router.push("/");
    } catch (err) {
      setBusy(false);
      const e = err instanceof ApiError ? err : new ApiError(0, NETWORK_ERROR_MESSAGE);
      if (e.status === 422) {
        const first = (k: string) => e.errors[k]?.[0];
        setErrors({
          name: first("name"),
          email: first("email"),
          password: first("password"),
          confirm: first("password_confirmation"),
        });
        setMsg("入力内容を確認してください。（パスワードは入力し直してください）");
        setV((x) => ({ ...x, password: "", confirm: "" }));
        // メール重複などでメールの欄にエラーがあるときは、メールの欄へフォーカスを移す（F-01 の 6）
        if (first("email")) emailRef.current?.focus();
      } else if (e.status === 403) {
        // 画面の状態を作り直し、起動時の A-04 の確認でメイン画面へ進めるため、意図して再読み込みする
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
      } else {
        setMsg(e.isNetwork ? NETWORK_ERROR_MESSAGE : "サーバーでエラーが発生しました。しばらくしてからやり直してください。");
      }
    }
  };

  return (
    <AuthShell title="新規登録">
      <form onSubmit={submit} noValidate>
        {msg && <Banner kind="error">{msg}</Banner>}
        <Field label="ユーザー名" error={errors.name} hint="50文字以内。画面に表示される名前です">
          {({ id, describedBy, invalid }) => (
            <input id={id} ref={nameRef} name="name" type="text" autoComplete="nickname" value={v.name}
              aria-describedby={describedBy} aria-invalid={invalid || undefined}
              onChange={(e) => set("name", e.target.value)} onBlur={() => blur("name")} className={inputClass(invalid)} />
          )}
        </Field>
        <Field label="メールアドレス" error={errors.email}>
          {({ id, describedBy, invalid }) => (
            <input id={id} ref={emailRef} name="email" type="email" inputMode="email" autoComplete="username" value={v.email}
              aria-describedby={describedBy} aria-invalid={invalid || undefined}
              onChange={(e) => set("email", e.target.value)} onBlur={() => blur("email")} className={inputClass(invalid)} />
          )}
        </Field>
        <Field label="パスワード" error={errors.password} hint={PASSWORD_HINT}>
          {({ id, describedBy, invalid }) => (
            <PasswordInput id={id} name="password" describedBy={describedBy} invalid={invalid} value={v.password}
              onChange={(x) => set("password", x)} onBlur={() => blur("password")} autoComplete="new-password" />
          )}
        </Field>
        <Field label="パスワード（確認用）" error={errors.confirm}>
          {({ id, describedBy, invalid }) => (
            <PasswordInput id={id} name="password_confirmation" describedBy={describedBy} invalid={invalid} value={v.confirm}
              onChange={(x) => set("confirm", x)} onBlur={() => blur("confirm")} autoComplete="new-password" />
          )}
        </Field>
        <SubmitButton busy={busy} busyLabel="登録しています…">登録</SubmitButton>
        {busy && <p className="mt-2 text-center text-xs text-muted" role="status">接続中…</p>}
      </form>
      <p className="mt-5 text-center text-xs text-muted">
        すでにアカウントをお持ちの方は{" "}
        <Link href="/login" className="whitespace-nowrap font-bold text-brand-700 underline underline-offset-2">ログインはこちら</Link>
      </p>
      <p className="mt-3 text-center text-xs">
        <ManualLink className="whitespace-nowrap font-bold text-brand-700 underline underline-offset-2">
          <span aria-hidden="true">📖 </span>はじめての方へ（かんたん操作ガイド）
        </ManualLink>
      </p>
    </AuthShell>
  );
}
