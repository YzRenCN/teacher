import { json, getToken } from '../_lib.js';

function unauthorized() {
  return json({ ok: false, error: '未授权' }, 401);
}

export async function onRequestGet({ request, env }) {
  if (!env.ADMIN_TOKEN || getToken(request) !== env.ADMIN_TOKEN) return unauthorized();

  const list = await env.DATA.list({ prefix: 'sub:', limit: 200 });
  const items = await Promise.all(
    list.keys.map(async (k) => {
      const v = await env.DATA.get(k.name, 'json');
      return v ? { key: k.name, ...v } : null;
    })
  );

  return json({ ok: true, items: items.filter(Boolean).sort((a, b) => b.ts - a.ts) });
}

export async function onRequestDelete({ request, env }) {
  if (!env.ADMIN_TOKEN || getToken(request) !== env.ADMIN_TOKEN) return unauthorized();

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: '请求格式错误' }, 400);
  }
  if (!body?.key || !String(body.key).startsWith('sub:')) {
    return json({ ok: false, error: '参数错误' }, 400);
  }

  await env.DATA.delete(String(body.key));
  return json({ ok: true });
}