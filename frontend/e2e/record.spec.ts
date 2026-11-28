/**
 * 【新規作成】frontend/e2e/record.spec.ts
 * 記録（W-03 の日ごとの入力）の E2E テスト。
 * Enter での確定（Q-128）、保存の永続化、元に戻す（Q-115）、他の利用者のデータが見えないことを確かめる。
 */
import { expect, test } from "@playwright/test";
import { logout, newUser, register, submitLogin } from "./helpers";

const UNDO = 'button[aria-label="直前の操作を元に戻す"]';

test("朝食を入力して Enter で確定すると保存され、再読み込みしても残る", async ({ page }) => {
  await register(page, newUser("rec"));
  const meal = page.locator('textarea[aria-label="朝食"]');

  await meal.click();
  await meal.fill("ごはん");
  await meal.press("Enter");
  await expect(meal).not.toBeFocused(); // Enter は改行ではなく確定
  await expect(meal).toHaveValue("ごはん");

  await page.reload();

  await expect(page.locator('textarea[aria-label="朝食"]')).toHaveValue("ごはん");
});

test("元に戻すで、直前の保存を取り消せる", async ({ page }) => {
  await register(page, newUser("undo"));
  const meal = page.locator('textarea[aria-label="朝食"]');
  await expect(page.locator(UNDO)).toBeDisabled(); // 操作の前は押せない

  await meal.click();
  await meal.fill("ごはん");
  await meal.press("Enter");
  await expect(page.locator(UNDO)).toBeEnabled();

  await page.locator(UNDO).click();

  await expect(page.locator('textarea[aria-label="朝食"]')).toHaveValue("");
  await expect(page.locator(UNDO)).toBeDisabled();

  await page.reload(); // 取り消しもサーバーに保存されている
  await expect(page.locator('textarea[aria-label="朝食"]')).toHaveValue("");
});

test("入力欄の中の Ctrl+Z では、アプリの元に戻す（履歴）が動かない", async ({ page }) => {
  await register(page, newUser("ctrlz"));
  const meal = page.locator('textarea[aria-label="朝食"]');
  await meal.click();
  await meal.fill("パン");
  const saved = page.waitForResponse((r) => r.url().includes("/summary") && r.request().method() === "PATCH");
  await meal.press("Enter");
  await saved; // 保存が終わってから、別の欄へ移る（遅い環境で、保存の途中に操作が重ならないようにする）
  const lunch = page.locator('textarea[aria-label="昼食"]');
  await lunch.click();
  await expect(lunch).toBeFocused();

  await page.keyboard.press("Control+z");
  await page.waitForTimeout(500); // アプリの元に戻すが動くなら、この間に通知が出る

  // 入力欄の中の Ctrl+Z は、ブラウザ標準の動きに任せる。アプリの履歴は動かず、「元に戻しました」も出ない。
  // （朝食の値そのものは見ない。Chrome の標準の取り消しは、OS によって別の欄の入力を戻すことがあるため）
  await expect(page.getByText("元に戻しました")).toHaveCount(0);
  await expect(page.locator(UNDO)).toBeEnabled();
});

test("別の利用者には、ほかの人の記録が見えない", async ({ page }) => {
  const a = newUser("owner");
  await register(page, a);
  const meal = page.locator('textarea[aria-label="朝食"]');
  await meal.click();
  await meal.fill("秘密の朝食");
  await meal.press("Enter");
  await expect(page.locator(UNDO)).toBeEnabled(); // 保存を待つ
  await logout(page);

  const b = newUser("other");
  await register(page, b);

  await expect(page.locator('textarea[aria-label="朝食"]')).toHaveValue("");
  await logout(page);

  await submitLogin(page, a.email, a.password); // 本人には残っている
  await expect(page.locator('textarea[aria-label="朝食"]')).toHaveValue("秘密の朝食");
});
