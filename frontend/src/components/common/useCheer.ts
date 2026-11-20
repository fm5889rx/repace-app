"use client";

/**
 * 【新規作成】frontend/src/components/common/useCheer.ts
 * 週の確定直後の労いのポップアップ（F-14）の状態を持つフック（W-03・W-06 で共通）。
 * 確定が済んだらすぐ「メッセージを用意しています…」を出し、メッセージが届いたらそれに差し替える。
 * メッセージを取れなかったとき（通信の失敗）は、汎用の一文を出す。確定そのものに失敗したときは何も出さない。
 * 待っている間にポップアップを閉じたら、あとから届いても出さない。
 */
import { useCallback, useRef, useState } from "react";

/** メッセージを取れなかったときに出す、汎用の一文（設計: F-14 の画面の項）。 */
export const FALLBACK_CHEER = "1週間、おつかれさまでした。ゆっくり休んでくださいね。";

interface CheerState {
  waiting: boolean;
  message: string | null;
}

const CLOSED: CheerState = { waiting: false, message: null };

export function useCheer() {
  const [state, setState] = useState<CheerState>(CLOSED);
  const seq = useRef(0);

  /** 確定を実行する。exec は、確定の完了時に onConfirmed を呼び、労いメッセージ（取れなければ null）を返す。 */
  const run = useCallback((exec: (onConfirmed: () => void) => Promise<string | null>) => {
    const id = ++seq.current;
    let confirmed = false;
    void exec(() => {
      confirmed = true;
      if (seq.current === id) setState({ waiting: true, message: null });
    }).then((msg) => {
      if (seq.current !== id) return; // 待つ間に閉じられた
      if (msg !== null) setState({ waiting: false, message: msg });
      else setState(confirmed ? { waiting: false, message: FALLBACK_CHEER } : CLOSED);
    });
  }, []);

  /** ポップアップを閉じる（待っている途中なら、届いても出さない）。 */
  const close = useCallback(() => {
    seq.current++;
    setState(CLOSED);
  }, []);

  return { waiting: state.waiting, message: state.message, run, close };
}
