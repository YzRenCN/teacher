import { json, sha256 } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: '请求格式错误' }, 400);
  }

  const name = String(body?.name || '').trim();
  const score = Number(body?.score);

  if (!name || name.length > 40) {
    return json({ ok: false, error: '教师姓名无效' }, 400);
  }
  if (!Number.isInteger(score) || score < 1 || score > 5) {
    return json({ ok: false, error: '评分需为 1-5 的整数' }, 400);
  }

  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For') ||
    'unknown';

  // 同一 IP 对同一老师只能评一次（后评覆盖前评）
  const key = `rate:${name}:${await sha256(ip + '|' + name)}`;

  try {
    await env.DATA.put(key, JSON.stringify({ name, score, ts: Date.now() }));
  } catch {
    return json({ ok: false, error: '存储失败' }, 500);
  }

  return json({ ok: true });
}