import { useState, type ReactNode } from "react";

export function MobileHint({ children }: { children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  return <div className="mobile-hint" data-expanded={expanded}>
    <button type="button" className="mobile-only hint-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? "풀이 도움말 접기 −" : "풀이 도움말 보기 +"}
    </button>
    <div className="mobile-hint-content">{children}</div>
  </div>;
}
