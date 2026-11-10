import schoolAisle from "../../../shared/school-aisle.webp";

interface StartScreenProps {
  onStart: () => void;
  loading: boolean;
}

export function StartScreen({ onStart, loading }: StartScreenProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-cover bg-center p-8" style={{ backgroundImage: `url(${schoolAisle})` }}>
      <h1 className="text-2xl font-bold">학교 복도 볼링</h1>
      <section className="bowling-guide">
        <h2>* 학교 복도 볼링 규칙 *</h2>
        <p><b>① 공의 반지름 구하기</b><br /></p>
        <p><b>② 공의 출발 위치 정하기</b><br /></p>
        <p><b>③ 10핀 도전 후 특별 배치 2번</b></p>
        <p>공 크기를 맞추면 10점 + 3번 투구 각 최대 10점 = 총 40점이에요.</p>
      </section>
      <button
        onClick={onStart}
        disabled={loading}
        className="rounded bg-blue-600 px-8 py-4 text-xl font-semibold text-white disabled:opacity-50"
      >
        {loading ? "시작하는 중..." : "이해했어요 · 볼링 시작"}
      </button>
    </div>
  );
}
