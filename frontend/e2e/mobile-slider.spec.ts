/**
 * 【新規作成】frontend/e2e/mobile-slider.spec.ts
 * スマホ（W-06）の疲労感スライダーの誤操作防止（Ver.1.1.0。モニターの意見の反映）と、所感の記入例の確認。
 * 指（タッチ）は、縦へ動かしたり触れただけでは値が変わらず、横へなぞったときだけ変わる。
 */
import { expect, test, type Locator } from "@playwright/test";
import { newUser, register } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

/** 指（pointerType=touch）の操作を、スライダーへ順に送る。 */
async function touch(slider: Locator, moves: Array<{ type: "down" | "move" | "up"; dx: number; dy: number }>) {
  const box = (await slider.boundingBox())!;
  const cx = box.x + box.width * 0.2;
  const cy = box.y + box.height / 2;
  for (const m of moves) {
    await slider.dispatchEvent(`pointer${m.type}`, {
      pointerId: 7,
      pointerType: "touch",
      isPrimary: true,
      clientX: cx + m.dx,
      clientY: cy + m.dy,
      bubbles: true,
    });
  }
}

test.describe("疲労感スライダー（スマホ）", () => {
  test("縦へ動かしたり触れただけでは値が変わらず、横へなぞると変わる", async ({ page }) => {
    await register(page, newUser("slider"));
    const slider = page.getByRole("slider", { name: "疲労感（元気の残量）" });
    await slider.scrollIntoViewIfNeeded();
    await expect(slider).not.toHaveAttribute("aria-valuenow", /.+/);

    // 触れてすぐ離す（スクロールを止めるための指）
    await touch(slider, [{ type: "down", dx: 0, dy: 0 }, { type: "up", dx: 0, dy: 0 }]);
    await expect(slider).not.toHaveAttribute("aria-valuenow", /.+/);

    // 縦へ動かす（画面のスクロール）
    await touch(slider, [
      { type: "down", dx: 0, dy: 0 },
      { type: "move", dx: 2, dy: 30 },
      { type: "move", dx: 4, dy: 60 },
      { type: "up", dx: 4, dy: 60 },
    ]);
    await expect(slider).not.toHaveAttribute("aria-valuenow", /.+/);

    // 横へなぞる
    await touch(slider, [
      { type: "down", dx: 0, dy: 0 },
      { type: "move", dx: 30, dy: 2 },
      { type: "move", dx: 90, dy: 3 },
      { type: "up", dx: 90, dy: 3 },
    ]);
    await expect(slider).toHaveAttribute("aria-valuenow", /^\d+$/);
  });

  test("今週の所感の欄に、記入例が出る", async ({ page }) => {
    await register(page, newUser("hint"));
    await expect(page.getByLabel("今週の所感（250字）")).toHaveAttribute("placeholder", /目標の達成度合い/);
  });
});
