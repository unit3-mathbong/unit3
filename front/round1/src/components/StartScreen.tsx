import schoolAisle from "../../../shared/school-aisle.png";

interface StartScreenProps {
  onStart: () => void;
  loading: boolean;
}

export function StartScreen({ onStart, loading }: StartScreenProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-cover bg-center p-8" style={{ backgroundImage: `url(${schoolAisle})` }}>
      <h1 className="text-2xl font-bold">학교 복도 볼링</h1>
      <section className="bowling-guide">
        <h2>1라운드 · 먼저 조준하는 법을 배워요</h2>
        <p><b>① 공의 반지름 구하기</b><br />반지름 = 둘레 ÷ 6 (π = 3). 예를 들어 둘레가 60cm라면 반지름은 10cm예요.</p>
        <p><b>② 핀 옆으로 공 보내기</b><br />핀의 반지름은 6cm예요. 공과 핀이 닿을 때 두 중심 사이의 거리는 ‘공 반지름 + 6’예요.</p>
        <p><b>③ 튕길 방향의 반대쪽을 조준해요</b><br />핀을 오른쪽으로 보내려면 핀 위치에서 두 반지름의 합을 빼고, 왼쪽으로 보내려면 더하세요.</p>
        <p>예: 핀 위치 50cm, 공 반지름 10cm → 오른쪽으로 튕기려면 50 − 10 − 6 = <b>34cm</b>를 조준해요.</p>
        <p>각 단계마다 기회는 3번! 문제에 나온 공 크기와 핀 위치를 사용하세요.</p>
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
