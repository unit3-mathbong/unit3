interface StageResultScreenProps {
  correct: boolean;
  explanation: string;
  buttonLabel: string;
  onContinue: () => void;
}

export function StageResultScreen({
  correct,
  explanation,
  buttonLabel,
  onContinue,
}: StageResultScreenProps) {
  return (
    <div className="flex flex-col items-center gap-4 p-8 text-center">
      <h2 className="text-2xl font-bold">{correct ? "정답!" : "아쉬워요"}</h2>
      <p className="text-lg">{explanation}</p>
      <button
        onClick={onContinue}
        className="rounded bg-blue-600 px-6 py-3 text-lg font-semibold text-white"
      >
        {buttonLabel}
      </button>
    </div>
  );
}
