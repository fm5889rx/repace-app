/**
 * 【新規作成】frontend/e2e/day-panel.spec.ts
 * PC（W-03）の日パネルの「間食・飲酒」の折りたたみ（Ver.1.1.2）。
 * 初期は折りたたみ（縦の解像度が低い画面でも、1画面に収まりやすくする）。保存済みの文字がある日は、最初から展開する。
 */
import { expect, test } from "@playwright/test";
import { newUser, register } from "./helpers";

test.describe("日パネルの間食・飲酒（PC）", () => {
  test("初期は折りたたみで、ボタンで展開できる", async ({ page }) => {
    await register(page, newUser("fold"));
    const open = page.getByRole("button", { name: "＋ 間食・飲酒を入力する" });
    await expect(open).toBeVisible();
    await expect(page.locator('textarea[aria-label="朝食"]')).toBeVisible();
    await expect(page.locator('[aria-label="間食"]')).toHaveCount(0);
    await expect(page.locator('[aria-label="飲酒"]')).toHaveCount(0);

    await open.click();
    await expect(page.locator('[aria-label="間食"]')).toBeVisible();
    await expect(page.locator('[aria-label="飲酒"]')).toBeVisible();
    await expect(open).toHaveCount(0);
  });

  test("間食を保存した日は、開き直すと最初から展開している", async ({ page }) => {
    await register(page, newUser("fold2"));
    await page.getByRole("button", { name: "＋ 間食・飲酒を入力する" }).click();
    const snack = page.locator('[aria-label="間食"]');
    await snack.fill("クッキー");
    await snack.blur();
    await expect(page.getByText("保存しました")).toBeVisible();

    await page.reload();
    await expect(page.locator('textarea[aria-label="朝食"]')).toBeVisible();
    await expect(page.locator('[aria-label="間食"]')).toHaveValue("クッキー");
    await expect(page.getByRole("button", { name: "＋ 間食・飲酒を入力する" })).toHaveCount(0);
  });

  test("間食を入れていない日は、日を切り替えても折りたたみのまま", async ({ page }) => {
    await register(page, newUser("fold3"));
    await page.getByRole("button", { name: "＋ 間食・飲酒を入力する" }).click();
    await expect(page.locator('[aria-label="間食"]')).toBeVisible();
    // 週の先頭と末尾の日を順に選ぶ（どちらかは今日と別の日）。別の日のパネルは、折りたたみに戻る
    const rows = page.getByRole("button", { name: /の記録を開く$/ });
    await rows.first().click();
    await rows.last().click();
    await expect(page.getByRole("button", { name: "＋ 間食・飲酒を入力する" })).toBeVisible();
  });
});
