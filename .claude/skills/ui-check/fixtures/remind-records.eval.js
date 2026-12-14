// 定时提醒：切到记录页；6 秒时滚到底看「定时提醒（本月）」（小窗那边 popup-eval 已点了站起来的 Get）
(() => {
  document.querySelector('.tabs [data-view="records"]').click();
  setTimeout(() => { const r = document.querySelector('#recordsView .rec-body'); if (r) r.scrollTop = r.scrollHeight; }, 4500);
})();
