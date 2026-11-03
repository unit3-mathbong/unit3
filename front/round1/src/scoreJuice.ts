import gsap from "gsap";

// 득점 순간의 연출. round2/src/scoreJuice.js, round3/src/scoreJuice.js에 같은 내용이
// 있다. 세 앱이 각자 번들되고 공유 JS 빌드 경로가 없어서 복제하는 쪽을 택했다.
// front/shared에 두면 bare import인 "gsap"이 그 디렉토리에서 풀리지 않는다.
// steps() 이징은 픽셀 테마의 steps(2) 전환과 결을 맞추기 위한 것이다. 부드러운
// 이징을 쓰면 픽셀 화면에서 숫자가 미끄러지는 것처럼 보인다.
const stepped = (steps: number) => `steps(${steps})`;
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface ScoreJuice {
  board: HTMLElement | null;
  score: HTMLElement | null;
  gain: HTMLElement | null;
  from: number;
  to: number;
  /** 점수판 표기를 그대로 따라가기 위한 변환. 기본값은 String. */
  format?: (value: number) => string;
}

export function playScoreJuice({ board, score, gain, from, to, format = String }: ScoreJuice): gsap.core.Timeline | null {
  // 모션을 끈 방문자에게도 획득 점수는 보여야 한다. 움직임 없이 띄웠다가 지운다.
  if (reduced()) {
    if (score) score.textContent = format(to);
    if (!gain) return null;
    return gsap.timeline().set(gain, { opacity: 1, y: 0 }).set(gain, { opacity: 0 }, 1.6);
  }
  const counter = { value: from };
  const timeline = gsap.timeline();
  // 숫자는 React가 이미 최종 점수를 그려 놓은 뒤, 그 위를 굴려서 올린다.
  if (score) timeline.to(counter, {
    value: to, duration: .42, ease: stepped(10),
    onUpdate: () => { score.textContent = format(Math.round(counter.value)); },
    onComplete: () => { score.textContent = format(to); },
  }, 0);
  if (gain) timeline.fromTo(gain,
    { y: 0, opacity: 1 },
    { y: -34, opacity: 0, duration: .62, ease: stepped(8) }, 0);
  // 좌우 흔들기가 아니라 한 방향 킥. 맞은 쪽으로 밀렸다가 제자리로 돌아온다.
  if (board && to > from) timeline.to(board,
    { keyframes: [{ y: 6 }, { y: -2 }, { y: 0 }], duration: .24, ease: stepped(4) }, 0);
  return timeline;
}

// 풀이 단계를 한꺼번에 띄우지 않고 한 줄씩 넘긴다. 계산 순서를 눈으로 따라가게
// 하는 쪽이 목적이라, 전체 공개까지 0.5초를 넘기지 않는다.
export function revealSteps(steps: ArrayLike<Element> | null | undefined): gsap.core.Tween | null {
  if (!steps?.length || reduced()) return null;
  return gsap.from(steps, {
    opacity: 0, x: -14, duration: .22, ease: stepped(4), stagger: .14,
    clearProps: "opacity,transform",
  });
}
