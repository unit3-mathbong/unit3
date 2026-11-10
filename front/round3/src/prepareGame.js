// The local identity changes on restart; the server seed never drives a restart.
export async function prepareGame(request, search, localId, signal) {
  const sessionId = new URLSearchParams(search).get('session_id');
  let seed = localId;
  if (sessionId !== null) {
    const data = await request('/games/start', { method: 'POST', body: JSON.stringify({ session_id: sessionId }), signal });
    if (signal.aborted) return null;
    seed = data.submission_id;
    if (typeof seed !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seed)) throw new Error('Invalid submission ID');
  }
  const levels = await request(`/courts/${seed}`, { signal });
  if (signal.aborted) return null;
  return { seed, levels };
}
