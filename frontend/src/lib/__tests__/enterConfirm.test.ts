/**
 * 【新規作成】frontend/src/lib/__tests__/enterConfirm.test.ts
 * lib/enterConfirm.ts（Enter で確定する処理）のテスト。
 * 日本語の変換中（isComposing・Safari の keyCode 229）の Enter では確定しないことを重く見る。
 */
import type { KeyboardEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { confirmOnEnter, isImeEnter } from "@/lib/enterConfirm";

/** テスト用の最小のキーボードイベント。 */
function keyEvent(init: { key?: string; isComposing?: boolean; keyCode?: number }) {
  const blur = vi.fn();
  const preventDefault = vi.fn();
  const e = {
    key: init.key ?? "Enter",
    keyCode: init.keyCode ?? 13,
    nativeEvent: { isComposing: init.isComposing ?? false },
    preventDefault,
    currentTarget: { blur },
  };
  return { e: e as unknown as KeyboardEvent<HTMLInputElement>, blur, preventDefault };
}

describe("isImeEnter", () => {
  it("isComposing が true なら変換中", () => {
    expect(isImeEnter(keyEvent({ isComposing: true }).e)).toBe(true);
  });

  it("Safari のように isComposing が false でも、keyCode 229 なら変換中", () => {
    expect(isImeEnter(keyEvent({ isComposing: false, keyCode: 229 }).e)).toBe(true);
  });

  it("通常の Enter は変換中ではない", () => {
    expect(isImeEnter(keyEvent({}).e)).toBe(false);
  });
});

describe("confirmOnEnter", () => {
  it("通常の Enter は、改行を止めて blur する", () => {
    const { e, blur, preventDefault } = keyEvent({});
    confirmOnEnter(e);
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(blur).toHaveBeenCalledOnce();
  });

  it("変換中の Enter は、改行だけ止めて blur しない", () => {
    const a = keyEvent({ isComposing: true });
    confirmOnEnter(a.e);
    expect(a.preventDefault).toHaveBeenCalledOnce();
    expect(a.blur).not.toHaveBeenCalled();

    const b = keyEvent({ keyCode: 229 });
    confirmOnEnter(b.e);
    expect(b.blur).not.toHaveBeenCalled();
  });

  it("Enter 以外のキーは何もしない", () => {
    for (const key of ["a", "Tab", "Escape", " "]) {
      const { e, blur, preventDefault } = keyEvent({ key });
      confirmOnEnter(e);
      expect(preventDefault).not.toHaveBeenCalled();
      expect(blur).not.toHaveBeenCalled();
    }
  });
});
