/* 交易复盘系统 V4 · 全局深浅主题控制器（默认暖白手账浅色，共享 localStorage['tr-theme']） */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'tr-theme';
  const VALID = new Set(['light', 'dark']);

  function normalizeTheme(value) {
    return VALID.has(value) ? value : 'light';
  }

  function getTheme() {
    try {
      const saved = root.localStorage?.getItem(STORAGE_KEY);
      if (VALID.has(saved)) return saved;
    } catch (e) {}
    return 'light';
  }

  function updateButtonUI(btn, theme) {
    if (!btn) return;
    const isDark = theme === 'dark';
    btn.textContent = isDark ? '☀ 暖白' : '☾ 暗色';
    btn.setAttribute('aria-pressed', String(isDark));
    btn.title = isDark ? '切换为温润暖白浅色主题' : '切换为深焙胡桃暗色主题';
  }

  function syncMetaColorScheme(theme) {
    if (typeof document === 'undefined') return;
    let meta = document.querySelector('meta[name="color-scheme"]');
    if (!meta && document.head) {
      meta = document.createElement('meta');
      meta.name = 'color-scheme';
      document.head.appendChild(meta);
    }
    if (meta) meta.setAttribute('content', theme === 'dark' ? 'dark light' : 'light dark');
  }

  function applyTheme(theme, persist = true) {
    const next = normalizeTheme(theme);
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.dataset.theme = next;
      document.documentElement.setAttribute('data-theme', next);
      syncMetaColorScheme(next);
      document.querySelectorAll('#theme-toggle, [data-theme-toggle]').forEach(btn => updateButtonUI(btn, next));
    }
    if (persist) {
      try { root.localStorage?.setItem(STORAGE_KEY, next); } catch (e) {}
    }
    if (typeof root.dispatchEvent === 'function' && typeof root.CustomEvent === 'function') {
      try {
        root.dispatchEvent(new root.CustomEvent('tr-theme-change', { detail: { theme: next } }));
      } catch (e) {}
    }
    return next;
  }

  function toggleTheme() {
    const current = (typeof document !== 'undefined' && document.documentElement?.getAttribute('data-theme')) || getTheme();
    return applyTheme(current === 'dark' ? 'light' : 'dark', true);
  }

  function bindToggleButton(btn) {
    if (!btn) return;
    const current = (typeof document !== 'undefined' && document.documentElement?.getAttribute('data-theme')) || getTheme();
    updateButtonUI(btn, normalizeTheme(current));
    if (btn.dataset && btn.dataset.themeBound === '1') return;
    if (btn.dataset) btn.dataset.themeBound = '1';
    btn.addEventListener('click', () => {
      toggleTheme();
    });
  }

  const api = { STORAGE_KEY, normalizeTheme, getTheme, applyTheme, toggleTheme, bindToggleButton };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.TradeReviewTheme = api;
  }

  if (typeof document !== 'undefined') {
    applyTheme(getTheme(), false);
    const bindAll = () => {
      const btn = document.getElementById('theme-toggle');
      if (btn) bindToggleButton(btn);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bindAll, { once: true });
    } else {
      bindAll();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
