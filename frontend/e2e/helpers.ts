/**
 * 【新規作成】frontend/e2e/helpers.ts
 * E2E テストの共通部品。新しい利用者の用意（画面から登録）と、ログイン・ログアウトの操作。
 */
import { expect, type Page } from "@playwright/test";

export const PASSWORD = "Passw0rd-e2e1";

export interface TestUser {
  name: string;
  email: string;
  password: string;
}

/** 重ならない利用者を作る（メールは @example.test。毎回別の値）。 */
export function newUser(label = "e2e"): TestUser {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return { name: `E2E ${label}`, email: `${label}-${id}@example.test`, password: PASSWORD };
}

/** 登録画面（W-02）から登録する。成功すると、メイン画面へ進む。 */
export async function register(page: Page, user: TestUser): Promise<void> {
  await page.goto("/register");
  await page.locator('input[name="name"]').fill(user.name);
  await page.locator('input[name="email"]').fill(user.email);
  await page.locator('input[name="password"]').fill(user.password);
  await page.locator('input[name="password_confirmation"]').fill(user.password);
  await page.getByRole("button", { name: "登録", exact: true }).click();
  await expect(page.locator('textarea[aria-label="朝食"]')).toBeVisible();
}

/** ログイン画面（W-01）から、メールとパスワードを入れて送信する（結果は呼び出し側で確かめる）。 */
export async function submitLogin(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
}

/** ログアウトする（確認ダイアログまで操作）。 */
export async function logout(page: Page): Promise<void> {
  await page.getByRole("button", { name: "ログアウト", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "ログアウト", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
}
