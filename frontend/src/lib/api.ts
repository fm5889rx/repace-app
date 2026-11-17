/**
 * 【新規作成】frontend/src/lib/api.ts
 * Laravel API を呼ぶための共通の部品（Sanctum の SPA 認証。設計書 1.5）。
 * - ブラウザは常に Next.js の URL だけを呼ぶ（rewrites が /api/*・/sanctum/* を Laravel へ中継する。同一オリジン）。
 * - 状態を変えるリクエストの前に GET /sanctum/csrf-cookie を呼び、XSRF-TOKEN Cookie の値を X-XSRF-TOKEN に付ける。
 *   419（CSRF の不一致・期限切れ）のときは、Cookie を取り直して1回だけ再送する。
 * - エラー（422・429 など）は ApiError で投げ、画面が項目ごとのエラー・メッセージに変換する。
 */

/** API のエラー応答（HTTP ステータス・メッセージ・項目ごとのエラー）。 */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** 通信自体ができなかった（ネットワークエラー。status は 0）。 */
  get isNetwork(): boolean {
    return this.status === 0;
  }
}

/** 応答が長く返らなかったとき（Render のコールドスタートを超える待ち）の文言。 */
export const TIMEOUT_ERROR_MESSAGE = "サーバーから応答がありませんでした。しばらくしてから、もう一度お試しください。";

/** 通信できなかったときの文言（設計書 3.4）。 */
export const NETWORK_ERROR_MESSAGE = "通信できませんでした。ネットワークを確認してください。";

/** document.cookie から、URL エンコードされた XSRF-TOKEN の値を取り出す。 */
function xsrfToken(): string | null {
  const m = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
  return m ? decodeURIComponent(m[1]) : null;
}

/** CSRF Cookie を（なければ、または force のとき）取得する。 */
async function ensureCsrf(force = false): Promise<void> {
  if (!force && xsrfToken()) return;
  try {
    await fetch("/sanctum/csrf-cookie", { credentials: "same-origin", headers: { Accept: "application/json" } });
  } catch {
    throw new ApiError(0, NETWORK_ERROR_MESSAGE);
  }
}

interface Options {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** 待つ最長のミリ秒（既定 60 秒。Render のコールドスタート対策。超えたら status 0 の ApiError） */
  timeoutMs?: number;
}

/**
 * API を呼ぶ。2xx は本文（JSON。204 は null）を返し、それ以外は ApiError を投げる。
 * path は `/api/v1/...` の形で渡す。
 */
export async function apiFetch<T>(path: string, { method = "GET", body, timeoutMs = 60_000 }: Options = {}): Promise<T> {
  const changes = method !== "GET";
  if (changes) await ensureCsrf();

  const send = async (): Promise<Response> => {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const token = xsrfToken();
    if (changes && token) headers["X-XSRF-TOKEN"] = token;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      return await fetch(path, {
        method,
        headers,
        credentials: "same-origin",
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctl.signal,
      });
    } catch {
      throw new ApiError(0, ctl.signal.aborted ? TIMEOUT_ERROR_MESSAGE : NETWORK_ERROR_MESSAGE);
    } finally {
      clearTimeout(timer);
    }
  };

  let res = await send();
  if (res.status === 419 && changes) {
    await ensureCsrf(true);
    res = await send();
  }

  if (res.ok) return (res.status === 204 ? null : await res.json()) as T;

  let message = "サーバーでエラーが発生しました。";
  let errors: Record<string, string[]> = {};
  try {
    const json = (await res.json()) as { message?: string; errors?: Record<string, string[]> };
    if (res.status < 500 && json.message) message = json.message;
    errors = json.errors ?? {};
  } catch {
    /* 本文が JSON でなくても、ステータスだけで扱える */
  }
  throw new ApiError(res.status, message, errors);
}
