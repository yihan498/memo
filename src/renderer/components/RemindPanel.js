// 定时提醒的设置面板：每日页「晚间检查」旁边的铃铛按钮打开。改了立即生效，没有保存按钮。
// 规则在 services/reminders.js；弹窗和计时在 app.js
import { escapeHtml } from '../utils/helpers.js';
import { remindDay, EVERY_MIN, EVERY_MAX } from '../services/reminders.js';
import { dateKey } from '../services/dailyManager.js';

export class RemindPanel {
    /** cb: onUpdate(id, attrs) / onAdd(text, every) / onRemove(id) / onHours(hours) / onPause(paused) */
    constructor(getState, cb) {
        this.getState = getState;
        this.cb = cb;
        this.el = document.getElementById('remindPanel');
        this.body = document.getElementById('remindBody');
        this.isOpen = false;
        document.getElementById('remindClose').addEventListener('click', () => this.close());
        document.getElementById('remindBtn').addEventListener('click', () => (this.isOpen ? this.close() : this.open()));

        // 改动统一在 change 时生效（输入框打完离开或回车）；删除要点两次
        this.body.addEventListener('change', (e) => {
            const t = e.target, row = t.closest('[data-rid]');
            if (t.id === 'rhStart' || t.id === 'rhEnd') {
                const start = document.getElementById('rhStart').value, end = document.getElementById('rhEnd').value;
                if (start && end) this.cb.onHours({ start, end });
                return;
            }
            if (!row) return;
            if (t.classList.contains('r-text')) this.cb.onUpdate(row.dataset.rid, { text: t.value });
            if (t.classList.contains('r-every')) this.cb.onUpdate(row.dataset.rid, { every: t.value });
        });
        this.body.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.id === 'rPause') { this.cb.onPause(!this.getState().remindPaused); return; }
            if (b.id === 'rAdd') { this.add(); return; }
            const row = b.closest('[data-rid]');
            if (!row) return;
            const id = row.dataset.rid;
            if (b.classList.contains('r-on')) {
                const r = this.getState().reminders.find(x => x.id === id);
                if (r) this.cb.onUpdate(id, { on: !r.on });
            }
            if (b.classList.contains('r-del')) {
                if (this.armed === id) { this.armed = null; this.cb.onRemove(id); return; }
                this.armed = id;
                b.textContent = '确认删除'; b.classList.add('danger');
                clearTimeout(this.armTimer);
                this.armTimer = setTimeout(() => { this.armed = null; this.render(); }, 3000);
            }
        });
        this.body.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            if (e.target.id === 'rNewText' || e.target.id === 'rNewEvery') { e.preventDefault(); this.add(); return; }
            if (e.target.tagName === 'INPUT') e.target.blur(); // 触发 change
        });
    }

    add() {
        const text = document.getElementById('rNewText'), every = document.getElementById('rNewEvery');
        if (!text.value.trim() || !every.value) { (text.value.trim() ? every : text).focus(); return; }
        // 先让出焦点：render() 遇到正在输入的框不重画，不让出的话新加的那条看不到
        if (this.body.contains(document.activeElement)) document.activeElement.blur();
        this.cb.onAdd(text.value, every.value);
    }

    open() {
        this.isOpen = true;
        this.el.classList.remove('hidden');
        this.render();
    }

    close() {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.el.classList.add('hidden');
    }

    /** 重画；正在输入的框保留焦点和内容（每 30 秒的 tick 也会叫到这里） */
    render() {
        if (!this.isOpen) return;
        const active = document.activeElement;
        if (active && this.body.contains(active) && active.tagName === 'INPUT') return;
        const s = this.getState();
        const today = remindDay(s.remindLog, dateKey());
        const rows = s.reminders.map(r => `<div class="r-row${r.on ? '' : ' off'}" data-rid="${escapeHtml(r.id)}">
                <button type="button" class="r-on${r.on ? ' on' : ''}" title="${r.on ? '开着，点一下关掉' : '关着，点一下打开'}"></button>
                <input class="r-text" type="text" value="${escapeHtml(r.text)}" title="提醒的内容（改完回车）">
                <span class="r-ev">每<input class="r-every" type="number" min="${EVERY_MIN}" max="${EVERY_MAX}" value="${r.every}" title="间隔分钟（${EVERY_MIN}–${EVERY_MAX}）">分</span>
                <button type="button" class="link-btn r-del" title="删除（点两次）；以前的次数记录保留">×</button>
            </div>`).join('');
        const todayLine = today.length
            ? today.map(e => `${escapeHtml(e.text)} <b>${e.got}/${e.shown}</b>`).join(' · ')
            : '还没弹过';
        this.body.innerHTML = `
            <div class="r-head">
                <span class="form-title">定时提醒</span>
                <button type="button" id="rPause" class="r-pause${s.remindPaused ? ' on' : ''}" title="上课、开会时暂停，回来再点一下继续（从那时重新数）">${s.remindPaused ? '已暂停 · 点击继续' : '暂停全部'}</button>
            </div>
            <div class="field">
                <span>提醒时段（所有提醒共用，时段外不弹）</span>
                <div class="r-hours"><input id="rhStart" type="time" value="${s.remindHours.start}"><em>–</em><input id="rhEnd" type="time" value="${s.remindHours.end}"></div>
            </div>
            <div class="field">
                <span>提醒（左边圆点开 / 关，名字和分钟改完回车）</span>
                ${rows || '<p class="hint">还没有提醒，在下面加一个</p>'}
                <div class="r-row r-new">
                    <input id="rNewText" type="text" placeholder="新提醒，如 眼保健操">
                    <span class="r-ev">每<input id="rNewEvery" class="r-every" type="number" min="${EVERY_MIN}" max="${EVERY_MAX}" value="30">分</span>
                    <button type="button" id="rAdd" class="add-btn" title="添加">+</button>
                </div>
            </div>
            <p class="hint">到点在屏幕右下角弹一个小窗：点 Get 算做到了，从那一刻重新数；点 × 或 5 分钟不点算忽视，从弹出那一刻重新数。关机、睡眠错过的不补弹。</p>
            <p class="r-today">今天点了 / 弹了：${todayLine}</p>`;
    }
}
