/**
 * 【新規作成】frontend/e2e/auth.spec.ts
 * 認証まわりの E2E テスト（F-01 登録・F-02 ログイン／ログアウト）。
 * 未ログインで保護された画面に入れないこと、登録・ログイン・ログアウトの流れ、失敗時の画面の表示を確かめる。
 */
import { expect, test } from "@playwright/test";
import { logout, newUser, register, submitLogin } from "./helpers";

test.describe("認証の保護", () => {
  for (const path of ["/", "/settings", "/preview"]) {
    test(`未ログインで ${path} を開くとログイン画面へ戻される`, async ({ page }) => {
      await page.goto(path);

      await expect(page).toHaveURL(/\/login/);
      await expect(page.locator('input[name="email"]')).toBeVisible();
    });
  }

  test("ログアウトしたあと、保護された画面を開くとログイン画面へ戻される", async ({ page }) => {
    await register(page, newUser());
    await logout(page);

    await page.goto("/");

    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("登録", () => {
  test("登録するとメイン画面（記録表）が開き、ログアウトするとメッセージが出る", async ({ page }) => {
    await register(page, newUser("reg"));

    await expect(page.getByRole("button", { name: "ログアウト", exact: true })).toBeVisible();
    await logout(page);
    await expect(page.getByText("ログアウトしました。")).toBeVisible();
  });

  test("同じメールでは登録できず、メール欄にエラーが出る", async ({ page }) => {
    const user = newUser("dup");
    await register(page, user);
    await logout(page);

    await page.goto("/register");
    await page.locator('input[name="name"]').fill("別の人");
    await page.locator('input[name="email"]').fill(user.email.toUpperCase()); // 大文字小文字は同じメールとして扱う
    await page.locator('input[name="password"]').fill(user.password);
    await page.locator('input[name="password_confirmation"]').fill(user.password);
    await page.getByRole("button", { name: "登録", exact: true }).click();

    await expect(page).toHaveURL(/\/register/);
    await expect(page.locator('input[name="email"]')).toBeFocused();
    await expect(page.locator('input[name="email"]')).toHaveAttribute("aria-invalid", "true");
  });

  test("パスワードが 8 文字未満・確認用が違うと、登録されない", async ({ page }) => {
    await page.goto("/register");
    await page.locator('input[name="name"]').fill("短い");
    await page.locator('input[name="email"]').fill(newUser("short").email);
    await page.locator('input[name="password"]').fill("short");
    await page.locator('input[name="password_confirmation"]').fill("different");
    await page.getByRole("button", { name: "登録", exact: true }).click();

    await expect(page).toHaveURL(/\/register/);
    await expect(page.locator('input[name="password"]')).toHaveAttribute("aria-invalid", "true");
  });

  for (const [label, weak, message] of [
    ["英字だけ", "abcdefghij", "英字と数字の両方"],
    ["よく使われるもの", "Password123", "よく使われるパスワード"],
  ] as const) {
    test(`パスワードが${label}だと、登録されず理由が出る（Q-129）`, async ({ page }) => {
      await page.goto("/register");
      await page.locator('input[name="name"]').fill("弱い");
      await page.locator('input[name="email"]').fill(newUser("weak").email);
      await page.locator('input[name="password"]').fill(weak);
      await page.locator('input[name="password_confirmation"]').fill(weak);
      await page.getByRole("button", { name: "登録", exact: true }).click();

      await expect(page).toHaveURL(/\/register/);
      await expect(page.locator('input[name="password"]')).toHaveAttribute("aria-invalid", "true");
      await expect(page.getByText(message).first()).toBeVisible();
    });
  }
});

test.describe("ログイン", () => {
  test("登録した利用者は、メールの大文字小文字を変えてもログインできる", async ({ page }) => {
    const user = newUser("login");
    await register(page, user);
    await logout(page);

    await submitLogin(page, user.email.toUpperCase(), user.password);

    await expect(page.locator('textarea[aria-label="朝食"]')).toBeVisible();
  });

  test("パスワードが違うとログインできず、エラーが出てパスワード欄が空になる", async ({ page }) => {
    const user = newUser("wrong");
    await register(page, user);
    await logout(page);

    await submitLogin(page, user.email, "wrong-password-1");

    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText("メールアドレスまたはパスワードが正しくありません", { exact: false })).toBeVisible();
    await expect(page.locator('input[name="password"]')).toHaveValue("");
  });

  test("存在しないメールでも、同じエラーになる（存在の有無を漏らさない）", async ({ page }) => {
    await submitLogin(page, newUser("nobody").email, "Passw0rd-none1");

    await expect(page.getByText("メールアドレスまたはパスワードが正しくありません", { exact: false })).toBeVisible();
  });

  test("ログイン済みで /login を開くと、メイン画面へ戻される", async ({ page }) => {
    await register(page, newUser("again"));

    await page.goto("/login");

    await expect(page.locator('textarea[aria-label="朝食"]')).toBeVisible();
  });
});
