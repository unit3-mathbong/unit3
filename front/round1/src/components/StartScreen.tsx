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
        <p><b>② 가운데에서 화살표 보고 굴리기</b><br />공은 늘 가운데(x = 53)에서 출발해요. 아래 바로 공이 화살표 위를 지날 곳을 1cm씩 정하세요. 핀은 화살표보다 5배 멀어서, 화살표에서 1cm 옆으로 가면 뒷줄 핀에서는 5cm 옆으로 가요.</p>
        <p><b>③ 몸풀기 1번 + 스페어 2번</b><br />1투구는 핀 10개, 2·3투구는 뒷줄 핀 하나만 남아요. 핀 좌표를 보고 화살표에서 몇 cm 옆으로 굴릴지 계산해 보세요.</p>
        <p>1투구는 쓰러뜨린 핀 1개마다 1점, 스페어는 맞히면 10점!</p>
        <p>공 크기를 맞추면 10점 + 1투구 최대 10점 + 스페어 2번 각 10점 = 총 40점이에요.</p>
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
