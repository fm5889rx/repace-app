/**
 * 【新規作成】frontend/src/lib/__tests__/api.test.ts
 * lib/api.ts（API 呼び出しの共通部品）のテスト。fetch と document.cookie を差し替えて、実通信はしない。
 * CSRF の取得と 419 の再送、422 の項目別エラー、5xx で内部メッセージを出さないこと、通信失敗・タイムアウトを重く見る。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch, NETWORK_ERROR_MESSAGE, TIMEOUT_ERROR_MESSAGE } from "@/lib/api";

/** JSON の応答を作る。 */
function res(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** 失敗するはずの呼び出しを待ち、投げられた ApiError を返す。 */
async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (e) {
    return e as ApiError;
  }
  throw new Error("ApiError が投げられるはず");
}

let cookie = "";
const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  cookie = "";
  fetchMock.mockReset();
  vi.stubGlobal("document", { get cookie() { return cookie; } });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("正常系", () => {
  it("GET は CSRF を取らず、JSON を返す", async () => {
    fetchMock.mockResolvedValueOnce(res(200, { data: 1 }));

    await expect(apiFetch("/api/v1/x")).resolves.toEqual({ data: 1 });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/x");
  });

  it("204 は null を返す", async () => {
    cookie = "XSRF-TOKEN=t";
    fetchMock.mockResolvedValueOnce(res(204));

    await expect(apiFetch("/api/v1/x", { method: "DELETE" })).resolves.toBeNull();
  });

  it("更新系は先に CSRF Cookie を取り、X-XSRF-TOKEN（デコード済み）を付ける", async () => {
    fetchMock.mockImplementationOnce(async () => {
      cookie = "XSRF-TOKEN=abc%3D%3D";
      return res(204);
    });
    fetchMock.mockResolvedValueOnce(res(200, { ok: true }));

    await apiFetch("/api/v1/x", { method: "POST", body: { a: 1 } });

    expect(fetchMock.mock.calls[0][0]).toBe("/sanctum/csrf-cookie");
    const init = fetchMock.mock.calls[1][1]!;
    expect((init.headers as Record<string, string>)["X-XSRF-TOKEN"]).toBe("abc==");
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    expect(init.body).toBe(JSON.stringify({ a: 1 }));
  });

  it("Cookie がすでにあれば、CSRF を取り直さない", async () => {
    cookie = "other=1; XSRF-TOKEN=tok";
    fetchMock.mockResolvedValueOnce(res(200, {}));

    await apiFetch("/api/v1/x", { method: "PUT", body: {} });

    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe("異常系", () => {
  it("419 のときは、CSRF を取り直して 1 回だけ再送する", async () => {
    cookie = "XSRF-TOKEN=old";
    fetchMock.mockResolvedValueOnce(res(419, { message: "CSRF token mismatch." }));
    fetchMock.mockResolvedValueOnce(res(204)); // csrf-cookie
    fetchMock.mockResolvedValueOnce(res(200, { ok: 1 }));

    await expect(apiFetch("/api/v1/x", { method: "POST", body: {} })).resolves.toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("419 が再送でも続けば、ApiError を投げる（無限に再送しない）", async () => {
    cookie = "XSRF-TOKEN=old";
    fetchMock.mockResolvedValue(res(419, { message: "CSRF token mismatch." }));

    await expect(apiFetch("/api/v1/x", { method: "POST", body: {} })).rejects.toMatchObject({ status: 419 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("GET の 419 は再送しない", async () => {
    fetchMock.mockResolvedValueOnce(res(419, { message: "x" }));

    await expect(apiFetch("/api/v1/x")).rejects.toMatchObject({ status: 419 });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("422 は、メッセージと項目ごとのエラーを持つ ApiError になる", async () => {
    cookie = "XSRF-TOKEN=t";
    fetchMock.mockResolvedValueOnce(res(422, { message: "入力に誤りがあります。", errors: { email: ["必須です。"] } }));

    const err = await failure(apiFetch("/api/v1/x", { method: "POST", body: {} }));

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, message: "入力に誤りがあります。", errors: { email: ["必須です。"] } });
    expect(err.isNetwork).toBe(false);
  });

  it("5xx は、サーバーの内部メッセージを画面に出さない", async () => {
    fetchMock.mockResolvedValueOnce(res(500, { message: "SQLSTATE[HY000]: 内部の情報" }));

    const err = await failure(apiFetch("/api/v1/x"));

    expect(err.status).toBe(500);
    expect(err.message).toBe("サーバーでエラーが発生しました。");
  });

  it("本文が JSON でなくても、ステータスだけで ApiError になる", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>Bad Gateway</html>", { status: 502 }));

    await expect(apiFetch("/api/v1/x")).rejects.toMatchObject({ status: 502, errors: {} });
  });

  it("通信できなければ、status 0 のネットワークエラーになる", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const err = await failure(apiFetch("/api/v1/x"));

    expect(err.isNetwork).toBe(true);
    expect(err.message).toBe(NETWORK_ERROR_MESSAGE);
  });

  it("CSRF Cookie を取れなくても、ネットワークエラーになる", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(apiFetch("/api/v1/x", { method: "POST", body: {} })).rejects.toMatchObject({ status: 0, message: NETWORK_ERROR_MESSAGE });
  });

  it("応答が来ないまま時間を超えると、タイムアウトの文言になる", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementationOnce((_url, init) => new Promise((_, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    }));

    const pending = failure(apiFetch("/api/v1/x", { timeoutMs: 1000 }));
    await vi.advanceTimersByTimeAsync(1001);
    const err = await pending;

    expect(err.status).toBe(0);
    expect(err.message).toBe(TIMEOUT_ERROR_MESSAGE);
  });
});
