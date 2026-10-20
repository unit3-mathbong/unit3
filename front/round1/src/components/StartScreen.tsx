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
        <p><b>② 드래그로 공 위치 조절하기</b><br />핀의 중심 좌표와 지름 12cm를 보고, 아래 바에서 공 중심을 1cm씩 움직이세요.</p>
        <p><b>③ 같은 공으로 세 번 플레이!</b><br />매 투구마다 새 핀 10개를 세워요. 공은 곧게 굴러가고, 맞은 핀이 뒤의 이웃 핀을 넘어뜨려요.</p>
        <p>공이 레인 밖으로 나가지 않게 조준하세요. 쓰러뜨린 핀 1개마다 1점!</p>
        <p>공 크기를 맞추면 10점 + 세 번의 투구 각 최대 10점 = 총 40점이에요.</p>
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
