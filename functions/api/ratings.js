import { json } from '../_lib.js';

export async function onRequestGet({ env }) {
  try {
    const list = await env.DATA.list({ prefix: 'rate:', limit: 1000 });

    const values = await Promise.all(
      list.keys.map((k) => env.DATA.get(k.name, 'json'))
    );

    const agg = {};
    for (const v of values) {
      if (!v || !v.name) continue;
      const e = agg[v.name] || (agg[v.name] = { sum: 0, count: 0 });
      e.sum += v.score;
      e.count += 1;
    }

    const out = {};
    for (const [name, e] of Object.entries(agg)) {
      out[name] = {
        avg: Number((e.sum / e.count).toFixed(2)),
        count: e.count,
      };
    }

    return json(out);
  } catch {
    // KV 未绑定时返回空，页面不会崩
    return json({});
  }
}