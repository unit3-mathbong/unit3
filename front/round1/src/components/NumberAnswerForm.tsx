import { useState, type FormEvent } from "react";

interface NumberAnswerFormProps {
  onSubmit: (value: number) => void;
  disabled?: boolean;
}

export function NumberAnswerForm({
  onSubmit,
  disabled,
}: NumberAnswerFormProps) {
  const [value, setValue] = useState("");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = Number(value);
    if (value.trim() === "" || Number.isNaN(parsed)) return;
    onSubmit(parsed);
    setValue("");
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        type="number"
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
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
    </form>
  );
}
