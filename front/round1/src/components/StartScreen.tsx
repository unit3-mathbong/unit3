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
        <p><b>① 공의 반지름 구하기</b><br />주어진 둘레로 반지름을 구하세요. 원주율은 3이에요.</p>
        <p><b>② 공의 출발 위치 정하기</b><br />X좌표를 1cm씩 움직여 공을 놓으세요. 공은 앞으로 직진해요. 시점 변경 버튼으로 위에서 보는 좌표평면을 확인할 수 있어요.</p>
        <p><b>③ 10핀 도전 후 특별 배치 2번</b><br />첫 투구는 항상 핀 10개예요. 두 번째와 세 번째는 모두 쓰러뜨릴 수 있는 특별 배치가 중복 없이 무작위로 나와요. 핀 좌표를 보고 공의 출발 위치를 계산해 보세요.</p>
        <p>매 투구는 쓰러뜨린 핀의 비율만큼 최대 10점! 10 × 쓰러뜨린 핀 수 ÷ 배치된 핀 수로 계산하고 소수점은 버려요.</p>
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
