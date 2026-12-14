// 定时提醒（站起来走走、喝水……）：每隔 N 分钟在屏幕右下角弹一个小窗，点 Get = 做到了，
// 5 分钟不点自动收起 = 忽视。纯函数，有测试（tests/remind.test.mjs）。
// 数据：reminders = [{ id, text, every(分钟), on, nextAt(毫秒时间戳 | null) }]
//       remindHours = { start, end }（'HH:MM'，所有提醒共用；结束早于开始 = 跨过 0 点；相等 = 全天）
//       remindLog = { 'YYYY-MM-DD': { [id]: { text, shown, got } } }（按弹出那天记）

const MIN = 60000;
export const IGNORE_MS = 5 * MIN;                 // 弹出后多久不点算忽视
export const EVERY_MIN = 10, EVERY_MAX = 480;     // 间隔范围（分钟）：短于忽视等待的 5 分钟会接连弹
export const DEFAULT_HOURS = { start: '09:00', end: '23:00' };
// 默认两条都关着：升级到这个版本的人不会突然开始弹窗，想用的到每日页铃铛里点开
export const DEFAULT_REMINDERS = [
    { id: 'stand', text: '站起来走走', every: 60, on: false, nextAt: null },
    { id: 'water', text: '喝水', every: 45, on: false, nextAt: null }
];

const toMin = hm => { const [h, m] = String(hm || '').split(':').map(Number); return h * 60 + m; };

/** now 在不在提醒时段里（含开始、不含结束） */
export function inHours(hours, now) {
    const d = new Date(now);
    const m = d.getHours() * 60 + d.getMinutes();
    const s = toMin(hours.start), e = toMin(hours.end);
    if (Number.isNaN(s) || Number.isNaN(e) || s === e) return true;
    return s < e ? m >= s && m < e : m >= s || m < e;
}

/** 间隔分钟数：取整并限制在 10–480，不是数字返回 null */
export function normEvery(v) {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n) || n <= 0) return null;
    return Math.min(EVERY_MAX, Math.max(EVERY_MIN, n));
}

/**
 * 每 30 秒调一次：排好下一次的时间，挑出该弹的。
 * pending = 正弹着、还没点也没过期的 id（不重复弹，nextAt 等它结束再定）。
 * - 关掉的、暂停中、时段外：不弹，清掉 nextAt（回来时从那一刻重新数）
 * - 还没排：从现在数一个间隔
 * - 过期超过一个间隔（关机、睡眠）：不补弹，从现在重新数
 * 没有任何变化时 reminders 原样返回（同一个数组）。
 */
export function tickReminders(reminders, { hours, paused, pending = [] }, now) {
    const due = [];
    let changed = false;
    const live = !paused && inHours(hours, now);
    const next = reminders.map(r => {
        if (pending.includes(r.id)) return r;
        let nextAt = r.nextAt ?? null;
        if (!r.on || !live) nextAt = null;
        else if (nextAt === null || now - nextAt > r.every * MIN) nextAt = now + r.every * MIN;
        else if (now >= nextAt) due.push(r);
        if (nextAt === (r.nextAt ?? null)) return r;
        changed = true;
        return { ...r, nextAt };
    });
    return { reminders: changed ? next : reminders, due };
}

/** 弹窗结束：点了 Get 传点的时刻，忽视传弹出的时刻；下一次 = 那一刻 + 间隔 */
export function resolveReminder(reminders, id, from) {
    return reminders.map(r => (r.id === id ? { ...r, nextAt: from + r.every * MIN } : r));
}

function bump(log, key, r, field) {
    const day = { ...(log[key] || {}) };
    const e = day[r.id] || { text: r.text, shown: 0, got: 0 };
    day[r.id] = { ...e, text: r.text, [field]: e[field] + 1 };
    return { ...log, [key]: day };
}
export const markShown = (log, key, r) => bump(log || {}, key, r, 'shown');
export const markGot = (log, key, r) => bump(log || {}, key, r, 'got');

/** 某一天每条提醒的 弹了几次 / 点了几次 */
export function remindDay(log, key) {
    return Object.entries((log || {})[key] || {}).map(([id, e]) => ({ id, ...e }));
}

/** 一段日期（含两端）里按名字合并的次数，按名字排 */
export function remindSummary(log, from, to) {
    const per = new Map();
    for (const [key, day] of Object.entries(log || {})) {
        if (key < from || key > to) continue;
        for (const e of Object.values(day)) {
            const p = per.get(e.text) || { text: e.text, shown: 0, got: 0 };
            p.shown += e.shown; p.got += e.got;
            per.set(e.text, p);
        }
    }
    return [...per.values()].sort((a, b) => a.text.localeCompare(b.text, 'zh'));
}

export function addReminder(reminders, text, every) {
    const t = String(text || '').trim(), n = normEvery(every);
    if (!t || !n) return reminders;
    return [...reminders, { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: t, every: n, on: true, nextAt: null }];
}

/** 改名字只改名字；改间隔或开关 = 从现在重新数 */
export function updateReminder(reminders, id, attrs) {
    return reminders.map(r => {
        if (r.id !== id) return r;
        const out = { ...r };
        if ('text' in attrs && String(attrs.text).trim()) out.text = String(attrs.text).trim();
        if ('every' in attrs && normEvery(attrs.every)) { out.every = normEvery(attrs.every); out.nextAt = null; }
        if ('on' in attrs) { out.on = !!attrs.on; out.nextAt = null; }
        return out;
    });
}

export const removeReminder = (reminders, id) => reminders.filter(r => r.id !== id);
