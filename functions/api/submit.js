import { json } from '../_lib.js';

const ALLOWED = ['name', 'gender', 'age', 'status', 'subject', 'classes', 'photo', 'location', 'bio', 'note'];

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: '请求格式错误' }, 400);
  }

  if (!body || !body.name || !String(body.name).trim()) {
    return json({ ok: false, error: '姓名不能为空' }, 400);
  }
  if (String(body.name).length > 40) {
    return json({ ok: false, error: '姓名过长' }, 400);
  }

  const record = { ts: Date.now() };
  for (const k of ALLOWED) {
    if (body[k] !== undefined && body[k] !== null) {
      record[k] = String(body[k]).slice(0, 300);
    }
  }

  const key = `sub:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  try {
    await env.DATA.put(key, JSON.stringify(record), {
      expirationTtl: 60 * 60 * 24 * 90, // 保留 90 天
    });
  } catch (e) {
    return json({ ok: false, error: '存储失败，请稍后重试' }, 500);
  }

  return json({ ok: true });
}