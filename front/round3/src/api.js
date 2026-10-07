const base = (import.meta.env.VITE_API_URL || '/round3/api').replace(/\/$/, '');
export async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers }, signal: options.signal || AbortSignal.timeout(10000) });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(typeof body.detail === 'string' ? body.detail : '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  }
  return response.json();
}
