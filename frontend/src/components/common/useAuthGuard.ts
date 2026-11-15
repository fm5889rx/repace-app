"use client";

/**
 * 【新規作成】frontend/src/components/common/useAuthGuard.ts
 * ログイン状態による画面の振り分け（設計書 3.2）。
 * - useRequireAuth: 未ログインなら W-01 へ遷移する（保護された画面用）。
 * - useRedirectIfAuthed: ログイン済みなら、フォームを見せずにメイン画面へ遷移する（W-01・W-02 用）。
 * どちらも、状態の復元が終わる（ready）までは何もせず、画面は「確認中…」を出す。
 */
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/AppStore";

export function useRequireAuth() {
  const { ready, user, loggedOut } = useAppStore();
  const router = useRouter();
  useEffect(() => {
    // ログアウトの直後は、W-01 に「ログアウトしました。」を出す（F-02 の 2.2）
    if (ready && !user) router.replace(loggedOut ? "/login?logged_out=1" : "/login");
  }, [ready, user, loggedOut, router]);
  return { ready, user, allowed: ready && user !== null };
}

export function useRedirectIfAuthed() {
  const { ready, user } = useAppStore();
  const router = useRouter();
  useEffect(() => {
    if (ready && user) router.replace("/");
  }, [ready, user, router]);
  return { checking: !ready || user !== null };
}
