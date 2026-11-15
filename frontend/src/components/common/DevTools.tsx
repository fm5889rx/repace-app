"use client";

/**
 * 【新規作成】frontend/src/components/common/DevTools.tsx
 * 先行 UI 実装用の開発ツール。画面の左下の「🛠」ボタンで開く。
 * モックのシナリオ（記録の量）、プレミアムアクセス（has_premium_access）、「今日」の日付、
 * ログアウトを切り替えて、画面や操作感を確かめられる。NEXT_PUBLIC_MOCK_TOOLS=false で出さない。
 * API をつなぐ段階で、このファイルごと外す。
 */
import { useState } from "react";
import Link from "next/link";
import { MOCK_TODAY_OPTIONS, SCENARIO_LABELS, type ScenarioName } from "@/mocks/rePaceMockData";
import { useAppStore } from "@/store/AppStore";

export function DevTools() {
  const s = useAppStore();
  const [open, setOpen] = useState(false);
  if (process.env.NEXT_PUBLIC_MOCK_TOOLS === "false") return null;
  return (
    <div className="rp-no-print fixed bottom-2 left-2 z-[90] text-xs">
      <button
        type="button"
        aria-label="開発ツール（モックの切り替え）"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="h-9 w-9 rounded-full border border-gray-300 bg-white/80 text-base opacity-70 shadow hover:opacity-100"
      >
        🛠
      </button>
      {open && (
        <div role="dialog" aria-label="開発ツール" className="mt-2 w-72 rounded-xl border border-gray-300 bg-white p-3 shadow-xl">
          <p className="mb-2 font-bold">モックの切り替え（先行UI用）</p>
          <label className="mb-2 block">
            <span className="mb-1 block text-muted">記録のシナリオ</span>
            <select
              value={s.scenario}
              onChange={(e) => s.setScenario(e.target.value as ScenarioName)}
              className="w-full rounded border border-gray-300 p-1.5"
            >
              {(Object.keys(SCENARIO_LABELS) as ScenarioName[]).map((k) => (
                <option key={k} value={k}>{SCENARIO_LABELS[k]}</option>
              ))}
            </select>
          </label>
          <label className="mb-2 block">
            <span className="mb-1 block text-muted">モックの「今日」</span>
            <select value={s.today} onChange={(e) => s.setToday(e.target.value)} className="w-full rounded border border-gray-300 p-1.5">
              {MOCK_TODAY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>
          {s.user ? (
            <label className="mb-2 flex items-center gap-2">
              <input type="checkbox" checked={s.user.has_premium_access} onChange={(e) => s.setPremium(e.target.checked)} />
              プレミアムアクセス（has_premium_access）
            </label>
          ) : (
            <p className="mb-2 text-muted">ログインするとプレミアムの切り替えが出ます。</p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={s.resetMock} className="rounded border border-gray-300 px-2 py-1.5 hover:bg-gray-50">記録を最初に戻す</button>
            {s.user && (
              <button type="button" onClick={() => void s.logout()} className="rounded border border-gray-300 px-2 py-1.5 hover:bg-gray-50">ログアウト</button>
            )}
          </div>
          <p className="mt-3 mb-1 font-bold">画面を確認する</p>
          <div className="flex flex-wrap gap-1.5">
            <Link href="/?date=2026-10-26" className="rounded border border-gray-300 px-2 py-1.5 hover:bg-gray-50">確定済みの週（10/26）</Link>
            <Link href="/no-such-page" className="rounded border border-gray-300 px-2 py-1.5 hover:bg-gray-50">404</Link>
            <Link href="/forbidden" className="rounded border border-gray-300 px-2 py-1.5 hover:bg-gray-50">403</Link>
          </div>
          <p className="mt-2 text-[11px] text-muted">招待コード（検証用）: REPACE2026</p>
        </div>
      )}
    </div>
  );
}
