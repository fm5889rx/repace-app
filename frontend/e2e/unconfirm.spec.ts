/**
 * 【新規作成】frontend/e2e/unconfirm.spec.ts
 * 週の確定の解除（R-10。PC W-03）の E2E テスト。
 * 前の週を確定 → 「確定を解除して編集する」→ 確認ダイアログ → 編集できる状態に戻り、所感が残ること、
 * やめた場合は確定のままであること、再読み込みしても解除が残ることを確かめる。
 */
import { expect, test, type Page } from "@playwright/test";
import { newUser, register } from "./helpers";

const REFLECTION = "最終日に記録漏れがあったが、おおむね落ち着いて過ごせた。";

/** 前の週へ移り、所感を入れて確定する（労いのダイアログも閉じる）。 */
async function confirmPreviousWeek(page: Page): Promise<void> {
  await page.getByRole("button", { name: "前の週" }).click();
  await expect(page.getByRole("button", { name: "次の週" })).toBeEnabled(); // 前の週の表示に切り替わるのを待つ
  const reflection = page.locator('textarea[aria-label="今週の所感"]');
  await reflection.fill(REFLECTION);
  await reflection.blur();
  await page.getByRole("button", { name: "所感を保存してこの週を完成させる" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "完成させる" }).click();
  await page.getByRole("button", { name: "ありがとう" }).click();
  await expect(page.getByText(/確定済み（\d{4}\/\d{2}\/\d{2}）/)).toBeVisible();
}

test("確定した週の確定を解除すると、編集できるようになり、所感は残る", async ({ page }) => {
  await register(page, newUser("unc"));
  await confirmPreviousWeek(page);
  await expect(page.locator('textarea[aria-label="今週の所感"]')).toBeDisabled();

  await page.getByRole("button", { name: "確定を解除して編集する" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("入力済みの所感はそのまま残ります");
  await page.getByRole("alertdialog").getByRole("button", { name: "解除する" }).click();

  await expect(page.getByText("確定を解除しました")).toBeVisible();
  await expect(page.getByText(/確定済み（/)).toHaveCount(0);
  const reflection = page.locator('textarea[aria-label="今週の所感"]');
  await expect(reflection).toBeEnabled();
  await expect(reflection).toHaveValue(REFLECTION);
  await expect(page.getByRole("button", { name: "所感を保存してこの週を完成させる" })).toBeEnabled();

  await page.reload();
  await page.getByRole("button", { name: "前の週" }).click();
  await expect(page.getByRole("button", { name: "次の週" })).toBeEnabled();
  await expect(page.locator('textarea[aria-label="今週の所感"]')).toBeEnabled();
  await expect(page.locator('textarea[aria-label="今週の所感"]')).toHaveValue(REFLECTION);
});

test("解除の確認で「やめる」を選ぶと、確定のまま変わらない", async ({ page }) => {
  await register(page, newUser("unc-cancel"));
  await confirmPreviousWeek(page);

  await page.getByRole("button", { name: "確定を解除して編集する" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "やめる" }).click();

  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page.getByText(/確定済み（/)).toBeVisible();
  await expect(page.locator('textarea[aria-label="今週の所感"]')).toBeDisabled();
});

test("解除した週は、もう一度確定できる", async ({ page }) => {
  await register(page, newUser("unc-again"));
  await confirmPreviousWeek(page);
  await page.getByRole("button", { name: "確定を解除して編集する" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "解除する" }).click();
  await expect(page.getByText("確定を解除しました")).toBeVisible();

  await page.getByRole("button", { name: "所感を保存してこの週を完成させる" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "完成させる" }).click();
  await page.getByRole("button", { name: "ありがとう" }).click();

  await expect(page.getByText(/確定済み（/)).toBeVisible();
});

test.describe("スマホ（W-06）", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("確定した週の確定を解除すると、編集できるようになり、所感は残る", async ({ page }) => {
    await page.goto("/register");
    const user = newUser("unc-sp");
    await page.locator('input[name="name"]').fill(user.name);
    await page.locator('input[name="email"]').fill(user.email);
    await page.locator('input[name="password"]').fill(user.password);
    await page.locator('input[name="password_confirmation"]').fill(user.password);
    await page.getByRole("button", { name: "登録", exact: true }).click();
    await expect(page.getByRole("button", { name: "前の週" })).toBeVisible();

    await page.getByRole("button", { name: "前の週" }).click();
    await expect(page.getByRole("button", { name: "次の週" })).toHaveAttribute("aria-disabled", "false"); // 前の週の表示に切り替わるのを待つ
    const reflection = page.getByPlaceholder("気がついたことを書き出しましょう");
    await reflection.fill(REFLECTION);
    await reflection.blur();
    await page.getByRole("button", { name: "所感を保存してこの週を完成させる" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "完成させる" }).click();
    await page.getByRole("button", { name: "ありがとう" }).click();
    await expect(page.getByText(/確定済み（\d{4}\/\d{2}\/\d{2}）/)).toBeVisible();
    await expect(reflection).toBeDisabled();

    await page.getByRole("button", { name: "確定を解除して編集する" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "解除する" }).click();

    await expect(page.getByText("確定を解除しました")).toBeVisible();
    await expect(page.getByText(/確定済み（/)).toHaveCount(0);
    await expect(reflection).toBeEnabled();
    await expect(reflection).toHaveValue(REFLECTION);
  });
});
