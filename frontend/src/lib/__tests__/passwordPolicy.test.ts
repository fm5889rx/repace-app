/**
 * 【新規作成】passwordPolicy.ts（パスワードの条件。Q-129）の単体テスト。サーバー（PasswordPolicy.php）と同じ条件であることを確かめる。
 * 異常系を重視する。
 */
import { describe, expect, it } from "vitest";
import {
  COMMON_PASSWORDS,
  MESSAGE_COMMON,
  MESSAGE_COMPOSITION,
  MESSAGE_PERSONAL,
  validatePassword,
} from "@/lib/passwordPolicy";

describe("validatePassword（パスワードの条件）", () => {
  it("空は、必須の文言（主語は呼び出し側で変えられる）", () => {
    expect(validatePassword("")).toBe("パスワードは必須項目です。");
    expect(validatePassword("", {}, "新しいパスワード")).toBe("新しいパスワードは必須項目です。");
  });

  it("8文字未満は、長さの文言が先に出る（英字と数字を含んでいても）", () => {
    expect(validatePassword("Ab1")).toBe("パスワードは8文字以上で入力してください。");
    expect(validatePassword("abcdef1", {}, "新しいパスワード")).toBe("新しいパスワードは8文字以上で入力してください。");
  });

  it("8文字ちょうどで、英字と数字を含むなら通る", () => {
    expect(validatePassword("abcdefg1")).toBeUndefined();
  });

  it("英字だけ・数字だけは通らない", () => {
    expect(validatePassword("abcdefghij")).toBe(MESSAGE_COMPOSITION);
    expect(validatePassword("1234567890")).toBe(MESSAGE_COMPOSITION);
  });

  it("全角の英数字は、英字・数字に数えない", () => {
    expect(validatePassword("ＡＢＣＤ１２３４")).toBe(MESSAGE_COMPOSITION);
    expect(validatePassword("あいうえお12345")).toBe(MESSAGE_COMPOSITION);
  });

  it("よく使われるパスワードは、大文字小文字を変えても通らない", () => {
    for (const p of ["password123", "Password123", "PASSWORD123", "Passw0rd", "qwerty123", "1q2w3e4r"]) {
      expect(validatePassword(p), p).toBe(MESSAGE_COMMON);
    }
  });

  it("一覧のパスワードは、すべて8文字以上で英字と数字を含み、小文字（先に別の条件で弾かれない）", () => {
    for (const p of COMMON_PASSWORDS) {
      expect(Array.from(p).length, p).toBeGreaterThanOrEqual(8);
      expect(p, p).toMatch(/[A-Za-z]/);
      expect(p, p).toMatch(/[0-9]/);
      expect(p, p).toBe(p.toLowerCase());
    }
  });

  it("メールアドレス全体・@ より前と同じものは通らない（大文字小文字は区別しない）", () => {
    const ctx = { email: "Taro1234@example.com" };
    expect(validatePassword("taro1234@EXAMPLE.com", ctx)).toBe(MESSAGE_PERSONAL);
    expect(validatePassword("TARO1234", ctx)).toBe(MESSAGE_PERSONAL);
  });

  it("ユーザー名と同じものは通らない（前後の空白と大文字小文字は無視）", () => {
    expect(validatePassword("TaroYamada1", { name: " taroyamada1 " })).toBe(MESSAGE_PERSONAL);
  });

  it("メールやユーザー名が空・未入力なら、その検査は行わない", () => {
    expect(validatePassword("Sunrise2026", { email: "", name: "  " })).toBeUndefined();
    expect(validatePassword("Sunrise2026")).toBeUndefined();
  });

  it("メールの一部を含むだけなら通る（同じときだけ弾く）", () => {
    expect(validatePassword("taro1234-Sunrise", { email: "taro1234@example.com" })).toBeUndefined();
  });

  it("日本語まじりのユーザー名でも、同じものは弾く", () => {
    expect(validatePassword("やまだtaro1234", { name: "やまだtaro1234" })).toBe(MESSAGE_PERSONAL);
  });
});
