import type { SplitStageResponse } from "../types";

interface ResultScreenProps {
  result: SplitStageResponse;
  number: number;
  onRestart: () => void;
}

function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;
}

export function ResultScreen({ result, number }: ResultScreenProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="text-sm text-slate-300">방문객 #{number}</p>
      <p data-testid="score" className="text-4xl">
        {result.score}점 <span className="text-lg">/ 6</span>
      </p>
      <p className="text-sm text-slate-300">
        1단계 {result.ball_points}점 · 2단계 {result.split_points}점
      </p>
      <p className="text-lg">{formatDuration(result.duration_ms ?? 0)}</p>
      <p className="text-lg">1라운드 볼링 완료!</p>
      <p className="max-w-xl text-sm">{result.explanation}</p>


      <p>상단의 2라운드 야구 버튼을 눌러 계속 진행하세요.</p>
    </div>
  );
}
