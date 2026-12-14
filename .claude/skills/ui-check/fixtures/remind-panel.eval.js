// 定时提醒：3 秒时点每日页的铃铛打开设置面板；7 秒时切到记录页（面板应自动关掉），点昨天那一格
(() => {
  setTimeout(() => document.getElementById('remindBtn').click(), 1500);
  setTimeout(() => {
    document.querySelector('.tabs [data-view="records"]').click();
    setTimeout(() => {
      const cells = [...document.querySelectorAll('.cal-cell')];
      const i = cells.findIndex(c => c.classList.contains('today'));
      if (i > 0) cells[i - 1].click();
    }, 300);
  }, 5500);
})();
