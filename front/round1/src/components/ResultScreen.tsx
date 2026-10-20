import type { SplitStageResponse } from "../types";
import { useEffect, useState } from "react";

interface ResultScreenProps {
  result: SplitStageResponse;
  number: number;
  gameId: string;
  onRestart: () => void;
}

function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;
}

export function ResultScreen({ result, number, gameId, onRestart }: ResultScreenProps) {
  const embedded = window.parent !== window;
  const [error, setError] = useState('');
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin === location.origin && event.source === window.parent && event.data?.type === 'round-transition-error') setError(String(event.data.message));
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);

  function handleContinue() {
    setError('');
    window.parent.postMessage(
      { type: "round-complete", round: 1, recordId: number, proof: gameId, advance: true },
      window.location.origin
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="text-sm text-slate-300">방문객 #{number}</p>
      <p data-testid="score" className="text-4xl">
        {result.score}점 <span className="text-lg">/ 40</span>
      </p>
      <p className="text-sm text-slate-300">
        공 크기 {result.ball_points}점 · 볼링 투구 {result.split_points}점
      </p>
      <p className="text-lg">{formatDuration(result.duration_ms ?? 0)}</p>
      <p className="text-lg">1라운드 볼링 완료!</p>
      <p className="max-w-xl text-sm">{result.explanation}</p>


      <button
        type="button"
        className="rounded bg-blue-600 px-6 py-3 text-lg font-semibold"
        onClick={embedded ? handleContinue : onRestart}
      >
        {embedded ? "2라운드 야구로 →" : "다시 하기"}
      </button>
      {embedded && <p>버튼을 누르면 기록을 저장하고 다음 라운드로 이동해요.</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
