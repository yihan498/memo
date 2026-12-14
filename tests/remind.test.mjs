import assert from 'node:assert/strict';
import {
    DEFAULT_REMINDERS, DEFAULT_HOURS, inHours, tickReminders, resolveReminder,
    markShown, markGot, addReminder, updateReminder, removeReminder, normEvery,
    remindDay, remindSummary, IGNORE_MS
} from '../src/renderer/services/reminders.js';

const at = (h, m = 0, d = 14) => new Date(2026, 11, d, h, m).getTime();   // 2026-12-14
const MIN = 60000;
const hours = { start: '09:00', end: '23:00' };
const base = [{ id: 'stand', text: '站起来走走', every: 60, on: true, nextAt: null }];

// 默认：两条提醒（关着，升级后不会突然弹），时段 09:00–23:00，消失前等 5 分钟
assert.equal(DEFAULT_REMINDERS.length, 2);
assert.equal(DEFAULT_REMINDERS.some(r => r.on), false);
assert.deepEqual(DEFAULT_REMINDERS.map(r => r.every), [60, 45]);
assert.deepEqual(DEFAULT_HOURS, { start: '09:00', end: '23:00' });
assert.equal(IGNORE_MS, 5 * MIN);

// 时段：含开始不含结束；结束早于开始 = 跨过 0 点
assert.equal(inHours(hours, at(9)), true);
assert.equal(inHours(hours, at(8, 59)), false);
assert.equal(inHours(hours, at(23)), false);
assert.equal(inHours({ start: '20:00', end: '02:00' }, at(1)), true);
assert.equal(inHours({ start: '20:00', end: '02:00' }, at(12)), false);
assert.equal(inHours({ start: '09:00', end: '09:00' }, at(3)), true);   // 开始 = 结束：全天

// 第一次进时段：从现在开始数一个间隔，不马上弹
let r = tickReminders(base, { hours, paused: false, pending: [] }, at(10));
assert.equal(r.due.length, 0);
assert.equal(r.reminders[0].nextAt, at(11));

// 到点：弹（nextAt 不动，等点了 Get 或忽视再定下一次）
r = tickReminders(r.reminders, { hours, paused: false, pending: [] }, at(11, 0));
assert.deepEqual(r.due.map(x => x.id), ['stand']);
// 已经弹着的不会重复弹
r = tickReminders(r.reminders, { hours, paused: false, pending: ['stand'] }, at(11, 1));
assert.equal(r.due.length, 0);

// 点 Get：从点的那一刻重新数；忽视：从弹出的那一刻重新数
assert.equal(resolveReminder(r.reminders, 'stand', at(11, 3))[0].nextAt, at(12, 3));
assert.equal(resolveReminder(r.reminders, 'stand', at(11, 0))[0].nextAt, at(12, 0));

// 过期太久（关机、睡眠超过一个间隔）：不补弹，从现在重新数
const stale = [{ ...base[0], nextAt: at(8, 30) }];
r = tickReminders(stale, { hours, paused: false, pending: [] }, at(10));
assert.equal(r.due.length, 0);
assert.equal(r.reminders[0].nextAt, at(11));
// 只过了一点（不到一个间隔）：照常弹
r = tickReminders([{ ...base[0], nextAt: at(9, 50) }], { hours, paused: false, pending: [] }, at(10));
assert.equal(r.due.length, 1);

// 时段外：不弹，清掉计划；回到时段内重新数
r = tickReminders([{ ...base[0], nextAt: at(22, 50) }], { hours, paused: false, pending: [] }, at(23, 5));
assert.equal(r.due.length, 0);
assert.equal(r.reminders[0].nextAt, null);
// 暂停、关掉的那条：同样不弹、清掉计划
r = tickReminders([{ ...base[0], nextAt: at(10) }], { hours, paused: true, pending: [] }, at(10, 5));
assert.equal(r.due.length, 0);
assert.equal(r.reminders[0].nextAt, null);
r = tickReminders([{ ...base[0], on: false, nextAt: at(10) }], { hours, paused: false, pending: [] }, at(10, 5));
assert.equal(r.due.length, 0);
assert.equal(r.reminders[0].nextAt, null);
// 没变化时返回同一个数组（调用方据此决定要不要存盘）
const steady = [{ ...base[0], nextAt: at(11) }];
assert.equal(tickReminders(steady, { hours, paused: false, pending: [] }, at(10)).reminders, steady);

// 记录：按天、按提醒记 弹了几次 / 点了几次（名字一起存，删掉提醒后记录还看得懂）
let log = markShown({}, '2026-12-14', base[0]);
log = markShown(log, '2026-12-14', base[0]);
log = markGot(log, '2026-12-14', base[0]);
assert.deepEqual(log['2026-12-14'].stand, { text: '站起来走走', shown: 2, got: 1 });
const water = { id: 'water', text: '喝水', every: 45 };
log = markShown(log, '2026-12-15', water);
assert.deepEqual(remindDay(log, '2026-12-14'), [{ id: 'stand', text: '站起来走走', shown: 2, got: 1 }]);
assert.deepEqual(remindDay(log, '2026-12-01'), []);
// 月汇总：按名字合并
log = markShown(log, '2026-11-30', base[0]);
assert.deepEqual(remindSummary(log, '2026-12-01', '2026-12-31'), [
    { text: '喝水', shown: 1, got: 0 },
    { text: '站起来走走', shown: 2, got: 1 }
]);

// 增删改：间隔 10–480 分钟；改间隔或开关 = 重新数
assert.equal(normEvery('30'), 30);
assert.equal(normEvery('5'), 10);
assert.equal(normEvery('999'), 480);
assert.equal(normEvery('abc'), null);
let list = addReminder(base, '  眼保健操 ', '20');
assert.equal(list.length, 2);
assert.equal(list[1].text, '眼保健操');
assert.equal(list[1].every, 20);
assert.equal(list[1].on, true);
assert.notEqual(list[1].id, 'stand');
assert.equal(addReminder(base, '  ', 20), base);       // 没写名字不加
assert.equal(addReminder(base, '喝水', 'x'), base);    // 间隔不对不加
list = updateReminder([{ ...base[0], nextAt: at(11) }], 'stand', { every: '90' });
assert.equal(list[0].every, 90);
assert.equal(list[0].nextAt, null);
list = updateReminder([{ ...base[0], nextAt: at(11) }], 'stand', { text: '起来活动' });
assert.equal(list[0].text, '起来活动');
assert.equal(list[0].nextAt, at(11));                    // 只改名字不重新数
assert.equal(updateReminder(base, 'stand', { text: ' ' })[0].text, '站起来走走');
assert.equal(removeReminder(list, 'stand').length, 0);

console.log('remind tests passed');
