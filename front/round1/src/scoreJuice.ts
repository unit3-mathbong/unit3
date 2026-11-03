import gsap from "gsap";

// 점수 롤링·획득 팝업·보드 킥을 하나의 타임라인에서 같이 돌린다.
// steps() 이징은 테마의 steps(2) 전환과 결을 맞추기 위한 것이다. 부드러운
// 이징을 쓰면 픽셀 화면에서 공중에 미끄러지는 것처럼 보인다.
const stepped = (steps: number) => `steps(${steps})`;

interface ScoreJuice {
  board: HTMLElement | null;
  score: HTMLElement | null;
  gain: HTMLElement | null;
  from: number;
  to: number;
}

export function playScoreJuice({ board, score, gain, from, to }: ScoreJuice): gsap.core.Timeline | null {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  const counter = { value: from };
  const timeline = gsap.timeline();
  // 숫자는 React가 이미 최종 점수를 그려 놓은 뒤, 그 위를 굴려서 올린다.
  if (score) timeline.to(counter, {
    value: to, duration: .42, ease: stepped(10),
    onUpdate: () => { score.textContent = String(Math.round(counter.value)); },
    onComplete: () => { score.textContent = String(to); },
  }, 0);
  if (gain) timeline.fromTo(gain,
    { y: 0, opacity: 1 },
    { y: -34, opacity: 0, duration: .62, ease: stepped(8) }, 0);
  // 좌우 흔들기가 아니라 한 방향 킥. 맞은 쪽으로 밀렸다가 제자리로 돌아온다.
  if (board && to > from) timeline.to(board,
    { keyframes: [{ y: 6 }, { y: -2 }, { y: 0 }], duration: .24, ease: stepped(4) }, 0);
  return timeline;
}
