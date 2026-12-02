/**
 * 【新規作成】frontend/src/lib/passwordPolicy.ts
 * パスワードの条件の検査（登録 W-02・再設定 W-07 で共通。Q-129。Ver.1.1.3）。サーバー（app/Rules/PasswordPolicy.php）と同じ条件。
 * (1) 8文字以上（コードポイントで数える）。 (2) 英字（A-Z・a-z）と数字（0-9）をどちらも含める（全角は数えない）。
 * (3) よく使われるパスワードではない（小文字にそろえて比べる）。 (4) メールアドレス（全体・@ より前）・ユーザー名と同じではない。
 * 条件を変えるときは、サーバー・ここ・設計書（F-01 の 2.1）の 3 か所をそろえる。ログイン時には、この条件をかけない。
 */

export const PASSWORD_MIN = 8;

export const PASSWORD_HINT = "8文字以上で、英字と数字の両方を含めてください";

export const MESSAGE_COMPOSITION = "パスワードは、英字と数字の両方を含めて入力してください。";
export const MESSAGE_COMMON = "よく使われるパスワードのため、使えません。別のパスワードにしてください。";
export const MESSAGE_PERSONAL = "メールアドレスやユーザー名と同じパスワードは使えません。別のパスワードにしてください。";

/** よく使われるパスワード（サーバーの PasswordPolicy::COMMON_PASSWORDS と同じ並び）。 */
export const COMMON_PASSWORDS: readonly string[] = [
  "password1", "password12", "password123", "password1234", "passw0rd", "p@ssw0rd", "p@ssword1",
  "qwerty123", "qwerty1234", "qwerty12345", "abc12345", "abc123456", "abcd1234", "a1b2c3d4",
  "1qaz2wsx", "1q2w3e4r", "q1w2e3r4", "zaq12wsx", "admin123", "admin1234", "welcome1", "welcome123",
  "letmein123", "iloveyou1", "monkey123", "dragon123", "master123", "login123", "test1234", "test12345",
  "pass1234", "changeme1", "sunshine1", "princess1", "football1", "baseball1",
];

export interface PasswordContext {
  email?: string;
  name?: string;
}

/**
 * パスワードを検査して、最初に当たった問題の文言を返す（問題がなければ undefined）。
 * @param label 長さの文言の主語（登録は「パスワード」、再設定は「新しいパスワード」）
 */
export function validatePassword(password: string, ctx: PasswordContext = {}, label = "パスワード"): string | undefined {
  if (!password) return `${label}は必須項目です。`;
  if (Array.from(password).length < PASSWORD_MIN) return `${label}は${PASSWORD_MIN}文字以上で入力してください。`;
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return MESSAGE_COMPOSITION;

  const lower = password.trim().toLowerCase();
  if (COMMON_PASSWORDS.includes(lower)) return MESSAGE_COMMON;
  if (personalValues(ctx).includes(lower)) return MESSAGE_PERSONAL;
  return undefined;
}

/** 同じにしてはいけない値（小文字）。メールは全体と @ より前、ユーザー名はそのまま。 */
function personalValues(ctx: PasswordContext): string[] {
  const values: string[] = [];
  const email = ctx.email?.trim().toLowerCase();
  if (email) {
    values.push(email, email.split("@")[0]);
  }
  const name = ctx.name?.trim().toLowerCase();
  if (name) values.push(name);
  return values.filter((v) => v !== "");
}
