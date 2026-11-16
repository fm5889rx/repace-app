"use client";

/**
 * 【変更】frontend/src/app/settings/page.tsx
 * W-04 設定画面（/settings）。未ログインなら W-01 へ遷移し、ログイン済みなら設定画面を出す。
 * 画面の本体は components/settings/SettingsScreen.tsx。
 */
import { useRequireAuth } from "@/components/common/useAuthGuard";
import { SettingsScreen } from "@/components/settings/SettingsScreen";

export default function SettingsPage() {
  const { allowed } = useRequireAuth();
  if (!allowed) return <p className="p-6 text-center text-sm text-muted">確認中…</p>;
  return <SettingsScreen />;
}
