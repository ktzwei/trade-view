(function (root) {
  'use strict';

  function readPalette() {
    const cs = root.getComputedStyle && typeof document !== 'undefined' && document.documentElement
      ? root.getComputedStyle(document.documentElement)
      : null;
    const pick = (name, fallback) => {
      const v = cs ? cs.getPropertyValue(name).trim() : '';
      return v || fallback;
    };
    return {
      bg: pick('--bg-subtle', '#f1ebe0'),
      grid: pick('--border-subtle', '#e1d8c9'),
      muted: pick('--ink-3', '#877c6e'),
      up: pick('--win', '#23684c'),
      down: pick('--loss', '#ad3f38'),
      accent: pick('--accent', '#8f5634')
    };
  }

  function mount(container, { rows, engine, initialTime, entryTime, onPick, actions = ['同向参考', '反向信号', '风险信号'], timeframe = '1H' }) {
    container.replaceChildren();
    const create = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const toolbar = create('div', 'chart-tools'), tf = create('select');
    tf.setAttribute('aria-label', '图表周期');
    for (const key of Object.keys(engine.TIMEFRAMES)) { const option = document.createElement('option'); option.value = key; option.textContent = key; tf.append(option); }
    tf.value = timeframe;
    toolbar.append(create('span', '', '选择已收盘 K 线'), tf);
    const canvas = create('canvas', 'review-candle-chart');
    canvas.height = 220;
    canvas.setAttribute('aria-label', '历史K线，点击选取参考');
    const seek = create('input');
    seek.type = 'range';
    seek.min = 0;
    seek.step = 1;
    seek.setAttribute('aria-label', '浏览历史K线');
    const info = create('p', 'chart-info'), buttons = create('div', 'actions'), status = create('p', 'hint');
    container.append(toolbar, canvas, seek, info, buttons, status);
    let candles = [], selected = null, offset = 0, visible = [], width = 600;
    const textTime = t => new Date(t + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');

    function show() {
      info.textContent = selected ? textTime(selected.time) + ' · O ' + selected.open + ' H ' + selected.high + ' L ' + selected.low + ' C ' + selected.close + ' · ' + (selected.confirmed ? '已确认收盘' : '区间不完整，不能绑定') : '点击图中 K 线，价格和时间会自动读取。';
      for (const button of buttons.children) button.disabled = !selected?.confirmed;
    }

    actions.forEach(action => {
      const button = create('button', '', action);
      button.type = 'button';
      button.onclick = () => {
        if (!selected?.confirmed) return;
        try { onPick(action, selected, tf.value); status.textContent = '已绑定 ' + action + ' · ' + textTime(selected.time); }
        catch (error) { status.textContent = error.message; }
      };
      buttons.append(button);
    });

    function draw() {
      const pal = readPalette();
      const rect = canvas.getBoundingClientRect();
      width = Math.max(260, rect.width || 600);
      const ratio = root.devicePixelRatio || 1;
      canvas.width = Math.round(width * ratio);
      canvas.height = 220 * ratio;
      const ctx = canvas.getContext('2d');
      ctx.scale(ratio, ratio);
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, width, 220);
      visible = candles.slice(offset, offset + 70);
      if (!visible.length) {
        ctx.fillStyle = pal.muted;
        ctx.font = '12px sans-serif';
        ctx.fillText('此周期暂无完整历史行情，系统继续保留未知。', 12, 100);
        return;
      }
      const low = Math.min(...visible.map(c => c.low)), high = Math.max(...visible.map(c => c.high)), span = high - low || 1, pad = 12, step = (width - 2 * pad) / visible.length, y = p => 185 - (p - low) / span * 160;
      ctx.strokeStyle = pal.grid;
      for (let i = 0; i < 4; i++) { const yy = 25 + i * 50; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(width, yy); ctx.stroke(); }
      visible.forEach((c, i) => {
        const x = pad + (i + 0.5) * step, color = c.close >= c.open ? pal.up : pal.down;
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, y(c.high));
        ctx.lineTo(x, y(c.low));
        ctx.stroke();
        ctx.fillRect(x - step * 0.3, Math.min(y(c.open), y(c.close)), Math.max(1, step * 0.6), Math.max(1, Math.abs(y(c.open) - y(c.close))));
        if (selected?.time === c.time) {
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 2;
          ctx.strokeRect(x - step * 0.45, 8, step * 0.9, 185);
          ctx.lineWidth = 1;
        }
      });
      if (Number.isFinite(entryTime)) {
        const i = visible.findIndex(c => c.time <= entryTime && c.time + c.durationMs > entryTime);
        if (i >= 0) { ctx.fillStyle = pal.accent; ctx.font = '10px sans-serif'; ctx.fillText('Entry', Math.min(width - 40, pad + i * step), 207); }
      }
      ctx.fillStyle = pal.muted;
      ctx.font = '10px sans-serif';
      ctx.fillText(textTime(visible[0].time), 8, 218);
      ctx.fillText(textTime(visible.at(-1).time), Math.max(8, width - 112), 218);
    }

    function reset() {
      candles = engine.aggregate(rows, tf.value);
      selected = null;
      seek.max = Math.max(0, candles.length - 70);
      const target = initialTime || entryTime || candles.at(-1)?.time;
      let index = candles.findIndex(c => c.time <= target && c.time + c.durationMs > target);
      if (index < 0) index = candles.length - 1;
      offset = Math.max(0, Math.min(Number(seek.max), index - 35));
      seek.value = offset;
      draw();
      show();
    }

    canvas.onclick = event => {
      const rect = canvas.getBoundingClientRect(), step = (width - 24) / visible.length, index = Math.floor((event.clientX - rect.left - 12) / step);
      selected = visible[Math.max(0, Math.min(visible.length - 1, index))] || null;
      draw();
      show();
    };
    tf.onchange = reset;
    seek.oninput = () => { offset = Number(seek.value); draw(); };
    reset();

    if (typeof root.addEventListener === 'function') {
      const onTheme = () => {
        if (!container.isConnected) { root.removeEventListener('tr-theme-change', onTheme); return; }
        draw();
      };
      root.addEventListener('tr-theme-change', onTheme);
    }
    if (root.ResizeObserver) {
      const observer = new ResizeObserver(() => { if (!container.isConnected) { observer.disconnect(); return; } draw(); });
      observer.observe(container);
    }
  }

  root.ReviewChart = { mount };
})(typeof globalThis !== 'undefined' ? globalThis : window);
