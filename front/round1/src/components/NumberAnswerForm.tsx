import { useEffect, useRef, useState, type FormEvent } from "react";
import { track } from "../track";

interface NumberAnswerFormProps {
  onSubmit: (value: number) => void;
  disabled?: boolean;
}

export function NumberAnswerForm({
  onSubmit,
  disabled,
}: NumberAnswerFormProps) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  // 고쳐 쓰는 과정 기록. 글자마다 남기지 않고 300ms 멈췄을 때의 값만 남긴다.
  const editTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(editTimer.current), []);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (disabled) return;
    const parsed = Number(value);
    if (value.trim() === "") return;
    clearTimeout(editTimer.current);
    if (!Number.isFinite(parsed) || parsed <= -1000 || parsed >= 1000) {
      track("answer_invalid", { value });
      setError("-1000보다 크고 1000보다 작은 숫자를 입력해 주세요.");
      return;
    }
    setError("");
    if (window.matchMedia('(max-width: 600px), (pointer: coarse) and (max-width: 950px) and (orientation: landscape)').matches) {
      (document.activeElement as HTMLElement | null)?.blur();
      document.querySelector('.bowling-lane')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    onSubmit(parsed);
    setValue("");
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
      <input
        type="number"
        step="any"
        inputMode="decimal"
        value={value}
        onChange={(e) => {
          const typed = e.target.value;
          setValue(typed); setError("");
          clearTimeout(editTimer.current);
          editTimer.current = setTimeout(() => track("answer_edit", { value: typed }), 300);
        }}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "answer-error" : undefined}
        disabled={disabled}
        aria-label="답 입력"
        className="min-w-0 flex-1 rounded border-2 border-slate-800 bg-white px-4 py-3 text-lg text-slate-900"
      />
      <button
        type="submit"
        disabled={disabled}
        className="shrink-0 whitespace-nowrap rounded bg-blue-600 px-6 py-3 text-lg font-semibold text-white disabled:opacity-50"
      >
        확인
      </button>
      {error && <p id="answer-error" role="alert" className="w-full text-sm text-red-700">{error}</p>}
    </form>
  );
}
