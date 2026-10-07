interface AttemptCounterProps {
  attemptsUsed: number;
  maxAttempts?: number;
}

export function AttemptCounter({
  attemptsUsed,
  maxAttempts = 3,
}: AttemptCounterProps) {
  return (
    <p className="text-sm text-slate-500">
      시도 {attemptsUsed}/{maxAttempts}
    </p>
  );
}
