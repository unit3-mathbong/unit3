import { aimError } from './aimValidation';

export default function ShotControls({ p, q, setP, setQ, a, valid, phase, shoot }) {
  const error = aimError(p, q);
  const disabled = phase !== 'aim';
  const adjust = (value, setValue, delta, min, max) => setValue(String(Math.min(max, Math.max(min, Math.round((Number(value) + delta) * 10) / 10))));
  return <form className="vertex-controls" onSubmit={event => { event.preventDefault(); shoot(); }}>
    <div className="vertex-equation"><span className="eyebrow">나의 슛 / 꼭짓점형</span><div className="vertex-formula">y = <output aria-label="자동 계산된 a">{valid ? a.toFixed(3) : 'a'}</output>(x − <label><span className="sr-only">꼭짓점의 x좌표 p</span><input aria-invalid={Boolean(error)} aria-describedby={error ? "aim-error" : undefined} inputMode="decimal" type="number" min="1" max="12" step="0.1" value={p} onChange={e => setP(e.target.value)} disabled={disabled} required /></label>)² + <label><span className="sr-only">꼭짓점의 높이 q</span><input aria-invalid={Boolean(error)} aria-describedby={error ? "aim-error" : undefined} inputMode="decimal" type="number" min="2.5" max="9" step="0.1" value={q} onChange={e => setQ(e.target.value)} disabled={disabled} required /></label></div><p>출발점 (0, 2) 고정 · a는 자동 계산</p></div>
    {error && <p className="aim-error" id="aim-error" role="alert">{error}</p>}
    <div className="touch-aim" aria-label="터치로 조준하기">
      <label>좌우 위치 p <output>{p}</output><input aria-label="좌우 위치 슬라이더" type="range" min="1" max="12" step="0.1" value={p || 1} onChange={e=>setP(e.target.value)} disabled={disabled} /></label>
      <label>최고 높이 q <output>{q}</output><input aria-label="최고 높이 슬라이더" type="range" min="2.5" max="9" step="0.1" value={q || 2.5} onChange={e=>setQ(e.target.value)} disabled={disabled} /></label>
      <div className="aim-steps" aria-label="0.1씩 정밀 조준">
        <button type="button" aria-label="p 0.1 줄이기" disabled={disabled || Number(p) <= 1} onClick={() => adjust(p, setP, -.1, 1, 12)}>p −</button>
        <button type="button" aria-label="p 0.1 늘리기" disabled={disabled || Number(p) >= 12} onClick={() => adjust(p, setP, .1, 1, 12)}>p +</button>
        <button type="button" aria-label="q 0.1 줄이기" disabled={disabled || Number(q) <= 2.5} onClick={() => adjust(q, setQ, -.1, 2.5, 9)}>q −</button>
        <button type="button" aria-label="q 0.1 늘리기" disabled={disabled || Number(q) >= 9} onClick={() => adjust(q, setQ, .1, 2.5, 9)}>q +</button>
      </div>
    </div>
    <p className="coordinate-help">p는 좌우 위치, q는 최고 높이예요. 값을 조절하면 예상 궤적이 바로 바뀝니다.</p>
    <button className="shoot primary" disabled={disabled || !valid}>슛 던지기 ↗<small>{phase === 'flying' ? 'IN THE AIR...' : 'SPACE TO SHOOT'}</small></button>
    <p className="vertex-hint" role="status">{valid ? `꼭짓점 (${p}, ${q}) · p로 좌우, q로 높이를 조절하세요.` : 'p는 1~12, q는 2.5~9. 궤적이 너무 가파르거나 평평하면 p를 조절하세요.'}</p>
  </form>;
}
