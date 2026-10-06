interface ErrorScreenProps {
  message: string;
  onRetry: () => void;
}

export function ErrorScreen({ message, onRetry }: ErrorScreenProps) {
  return (
    <div className="flex flex-col items-center gap-4 p-8 text-center">
      <h2 className="text-xl font-bold text-red-600">문제가 발생했습니다</h2>
      <p>{message}</p>
      <button
        onClick={onRetry}
        className="rounded bg-blue-600 px-6 py-3 text-lg font-semibold text-white"
      >
        처음부터 다시
      </button>
    </div>
  );
}
