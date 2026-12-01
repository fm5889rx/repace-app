/**
 * 【新規作成】frontend/e2e/password-reset.spec.ts
 * パスワードの再設定（W-07・A-07）の E2E テスト。
 * ユーザー名が一致しないときの欄ごとのエラー、一致したときの更新と新しいパスワードでのログイン、
 * 古いパスワードでログインできなくなることを確かめる。
 */
import { expect, test } from "@playwright/test";
import { logout, newUser, register, submitLogin } from "./helpers";

const NEW_PASSWORD = "Passw0rd-new2";

/** 再設定の画面で、4 つの欄を入れて送信する。 */
async function submitReset(page: import("@playwright/test").Page, email: string, name: string, password: string, confirm = password): Promise<void> {
  await page.goto("/forgot-password");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="name"]').fill(name);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="password_confirmation"]').fill(confirm);
  await page.getByRole("button", { name: "パスワードを再設定する" }).click();
}

test("ログイン画面のリンクから再設定の画面へ進める", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "パスワードをお忘れの方はこちら" }).click();

  await expect(page).toHaveURL(/\/forgot-password/);
  await expect(page.getByRole("heading", { name: "パスワードの再設定" })).toBeVisible();
});

test("メールとユーザー名が一致すると再設定でき、新しいパスワードでログインできる", async ({ page }) => {
  const user = newUser("reset");
  await register(page, user);
  await logout(page);

  await submitReset(page, user.email, user.name, NEW_PASSWORD);

  await expect(page).toHaveURL(/\/login\?password_reset=1/);
  await expect(page.getByText("パスワードを再設定しました", { exact: false })).toBeVisible();

  await submitLogin(page, user.email, user.password); // 古いパスワードは使えない
  await expect(page.getByText("メールアドレスまたはパスワードが正しくありません", { exact: false })).toBeVisible();

  await submitLogin(page, user.email, NEW_PASSWORD);
  await expect(page.locator('textarea[aria-label="朝食"]')).toBeVisible();
});

test("ユーザー名の大文字小文字が違うと、メール欄とユーザー名欄にエラーが出て、パスワード欄は空になる", async ({ page }) => {
  const user = newUser("case");
  await register(page, user);
  await logout(page);

  await submitReset(page, user.email, user.name.toLowerCase(), NEW_PASSWORD);

  await expect(page).toHaveURL(/\/forgot-password/);
  await expect(page.getByText("入力内容が一致しません。")).toBeVisible();
  await expect(page.getByText("ユーザー名が登録内容と一致しません。")).toBeVisible();
  await expect(page.locator('input[name="password"]')).toHaveValue("");
  await expect(page.locator('input[name="password_confirmation"]')).toHaveValue("");

  await submitLogin(page, user.email, user.password); // 更新されていない
  await expect(page.locator('textarea[aria-label="朝食"]')).toBeVisible();
});

test("存在しないメールでも、同じエラーになる（存在の有無を漏らさない）", async ({ page }) => {
  await submitReset(page, newUser("ghost").email, "だれか", NEW_PASSWORD);

  await expect(page.getByText("入力内容が一致しません。")).toBeVisible();
  await expect(page.getByText("ユーザー名が登録内容と一致しません。")).toBeVisible();
});

test("新しいパスワードが 8 文字未満・確認用が違うと、再設定されない", async ({ page }) => {
  const user = newUser("weak");
  await register(page, user);
  await logout(page);

  await submitReset(page, user.email, user.name, "short", "short");
  await expect(page).toHaveURL(/\/forgot-password/);

  await submitReset(page, user.email, user.name, NEW_PASSWORD, "Passw0rd-other");
  await expect(page).toHaveURL(/\/forgot-password/);

  await submitLogin(page, user.email, user.password); // どちらも更新されていない
  await expect(page.locator('textarea[aria-label="朝食"]')).toBeVisible();
});

test("ログイン済みでは、再設定の画面を開けずメイン画面へ戻される", async ({ page }) => {
  await register(page, newUser("loggedin"));

  await page.goto("/forgot-password");

  await expect(page.locator('textarea[aria-label="朝食"]')).toBeVisible();
});
