'use strict';

document.addEventListener('DOMContentLoaded', async () => {
  const STORAGE_KEY = 'tabsnap_snapshots';
  const MAX_SNAPSHOTS = 50;

  const els = {
    saveBtn: document.getElementById('saveBtn'),
    dedupeBtn: document.getElementById('dedupeBtn'),
    searchInput: document.getElementById('searchInput'),
    statusLine: document.getElementById('statusLine'),
    snapshotList: document.getElementById('snapshotList'),
    footerStats: document.getElementById('footerStats')
  };

  if (Object.values(els).some((el) => !el)) {
    return;
  }

  let allSnapshots = [];
  let searchQuery = '';

  function errorText(err) {
    if (err && typeof err.message === 'string' && err.message) {
      return err.message;
    }
    return String(err);
  }

  function setStatus(message, type) {
    els.statusLine.textContent = message || '';
    els.statusLine.className = 'status' + (type ? ' ' + type : '');
  }

  function guard(fn) {
    return function guarded(...args) {
      try {
        const result = fn(...args);
        if (result && typeof result.catch === 'function') {
          result.catch((err) => {
            setStatus('操作失败：' + errorText(err), 'error');
          });
        }
      } catch (err) {
        setStatus('操作失败：' + errorText(err), 'error');
      }
    };
  }

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function formatDateTime(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '时间未知';
    }
    return (
      date.getFullYear() +
      '-' +
      pad2(date.getMonth() + 1) +
      '-' +
      pad2(date.getDate()) +
      ' ' +
      pad2(date.getHours()) +
      ':' +
      pad2(date.getMinutes())
    );
  }

  function isSkippableUrl(url) {
    if (!url) {
      return true;
    }
    const lower = url.toLowerCase();
    return (
      lower.startsWith('chrome://') ||
      lower.startsWith('chrome-extension://') ||
      lower.startsWith('chrome-search://') ||
      lower.startsWith('edge://') ||
      lower.startsWith('about:') ||
      lower.startsWith('devtools://') ||
      lower.startsWith('view-source:')
    );
  }

  function normalizeUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl) {
      return '';
    }
    let out = rawUrl;
    try {
      const parsed = new URL(rawUrl);
      parsed.hash = '';
      out = parsed.toString();
    } catch (err) {
      const hashIndex = out.indexOf('#');
      if (hashIndex >= 0) {
        out = out.slice(0, hashIndex);
      }
    }
    out = out.replace(/\/+$/, '');
    return out;
  }

  function escapeMarkdownTitle(title) {
    return String(title)
      .replace(/\\/g, '\\\\')
      .replace(/\[/g, '\\[')
      .replace(/\]/g, '\\]')
      .replace(/\r?\n/g, ' ');
  }

  function sanitizeSnapshots(raw) {
    if (!Array.isArray(raw)) {
      return [];
    }
    const snapshots = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      if (typeof item.id !== 'string' || !item.id) {
        continue;
      }
      if (!Array.isArray(item.tabs)) {
        continue;
      }
      const tabs = [];
      for (const tab of item.tabs) {
        if (!tab || typeof tab !== 'object') {
          continue;
        }
        if (typeof tab.url !== 'string' || !tab.url) {
          continue;
        }
        tabs.push({
          title:
            typeof tab.title === 'string' && tab.title.trim()
              ? tab.title
              : tab.url,
          url: tab.url
        });
      }
      snapshots.push({
        id: item.id,
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name
            : '未命名快照',
        createdAt:
          typeof item.createdAt === 'string' && item.createdAt
            ? item.createdAt
            : new Date().toISOString(),
        tabs
      });
    }
    return snapshots.slice(0, MAX_SNAPSHOTS);
  }

  async function readStoredSnapshots() {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    return sanitizeSnapshots(result ? result[STORAGE_KEY] : null);
  }

  async function persistSnapshots(next) {
    try {
      await chrome.storage.local.set({ [STORAGE_KEY]: next });
      return true;
    } catch (err) {
      setStatus('写入本地存储失败：' + errorText(err), 'error');
      return false;
    }
  }

  async function loadSnapshots() {
    try {
      allSnapshots = await readStoredSnapshots();
      return true;
    } catch (err) {
      allSnapshots = [];
      setStatus('读取保存的快照失败：' + errorText(err), 'error');
      return false;
    }
  }

  async function saveCurrentWindow() {
    setStatus('正在读取当前窗口标签…', 'info');
    try {
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const items = [];
      for (const tab of tabs) {
        const url =
          typeof tab.url === 'string' && tab.url
            ? tab.url
            : typeof tab.pendingUrl === 'string'
              ? tab.pendingUrl
              : '';
        if (!url || isSkippableUrl(url)) {
          continue;
        }
        const title =
          typeof tab.title === 'string' && tab.title.trim()
            ? tab.title.trim()
            : url;
        items.push({ title, url });
      }

      if (items.length === 0) {
        setStatus('当前窗口没有可保存的标签页（chrome:// 等内部页面已跳过）', 'error');
        return;
      }

      let stored;
      try {
        stored = await readStoredSnapshots();
      } catch (err) {
        setStatus('读取已有快照失败：' + errorText(err), 'error');
        return;
      }

      const now = new Date();
      const snapshot = {
        id:
          Date.now().toString() +
          '-' +
          Math.random().toString(36).slice(2, 8),
        name:
          '快照 ' +
          formatDateTime(now.toISOString()) +
          ' (' +
          items.length +
          '个标签)',
        createdAt: now.toISOString(),
        tabs: items
      };

      const updated = [snapshot, ...stored].slice(0, MAX_SNAPSHOTS);
      const ok = await persistSnapshots(updated);
      if (!ok) {
        return;
      }

      allSnapshots = updated;
      setStatus('已保存 ' + items.length + ' 个标签', 'success');
      render();
    } catch (err) {
      setStatus('保存当前窗口失败：' + errorText(err), 'error');
    }
  }

  async function dedupeCurrentWindow() {
    setStatus('正在检查重复标签…', 'info');
    try {
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const seen = new Set();
      const duplicateIds = [];

      for (const tab of tabs) {
        const url = typeof tab.url === 'string' ? tab.url : '';
        if (!url) {
          continue;
        }
        const key = normalizeUrl(url);
        if (!key) {
          continue;
        }
        if (seen.has(key)) {
          if (typeof tab.id === 'number') {
            duplicateIds.push(tab.id);
          }
        } else {
          seen.add(key);
        }
      }

      if (duplicateIds.length > 0) {
        await chrome.tabs.remove(duplicateIds);
      }

      const kept = tabs.length - duplicateIds.length;
      setStatus(
        '关闭了 ' +
          duplicateIds.length +
          ' 个重复标签，保留 ' +
          kept +
          ' 个',
        duplicateIds.length > 0 ? 'success' : 'info'
      );
    } catch (err) {
      setStatus('查重失败：' + errorText(err), 'error');
    }
  }

  async function restoreSnapshot(snapshot) {
    const urls = snapshot.tabs
      .map((tab) => tab.url)
      .filter((url) => typeof url === 'string' && url);
    if (urls.length === 0) {
      setStatus('该快照没有可恢复的标签页', 'error');
      return;
    }
    setStatus('正在新窗口打开 ' + urls.length + ' 个标签…', 'info');
    try {
      await chrome.windows.create({ url: urls, focused: true });
      setStatus('已在新窗口打开 ' + urls.length + ' 个标签', 'success');
    } catch (err) {
      setStatus('恢复失败：' + errorText(err), 'error');
    }
  }

  function fallbackCopy(text) {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-1000px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch (err) {
      return false;
    }
  }

  async function exportSnapshot(snapshot, button) {
    const markdown = snapshot.tabs
      .map((tab) => '- [' + escapeMarkdownTitle(tab.title) + '](' + tab.url + ')')
      .join('\n');

    if (!markdown) {
      setStatus('该快照没有可导出的标签页', 'error');
      return;
    }

    let copied = false;
    let clipboardError = null;
    try {
      await navigator.clipboard.writeText(markdown);
      copied = true;
    } catch (err) {
      clipboardError = err;
      copied = fallbackCopy(markdown);
    }

    if (!copied) {
      setStatus(
        '复制失败：' + errorText(clipboardError || new Error('剪贴板不可用')),
        'error'
      );
      return;
    }

    setStatus('已复制', 'success');
    if (button) {
      const original = button.textContent;
      button.textContent = '已复制';
      setTimeout(() => {
        button.textContent = original;
      }, 1200);
    }
  }

  async function deleteSnapshot(snapshot) {
    if (!window.confirm('确定要删除「' + snapshot.name + '」吗？此操作不可撤销。')) {
      return;
    }
    const updated = allSnapshots.filter((item) => item.id !== snapshot.id);
    const ok = await persistSnapshots(updated);
    if (!ok) {
      return;
    }
    allSnapshots = updated;
    setStatus('已删除快照', 'success');
    render();
  }

  async function renameSnapshot(snapshot) {
    const input = window.prompt('重命名快照', snapshot.name);
    if (input === null) {
      return;
    }
    const name = input.trim();
    if (!name) {
      setStatus('快照名称不能为空', 'error');
      return;
    }
    if (name === snapshot.name) {
      return;
    }

    const updated = allSnapshots.map((item) =>
      item.id === snapshot.id ? { ...item, name } : item
    );
    const ok = await persistSnapshots(updated);
    if (!ok) {
      return;
    }
    allSnapshots = updated;
    setStatus('已重命名', 'success');
    render();
  }

  function snapshotMatches(snapshot, query) {
    if ((snapshot.name || '').toLowerCase().includes(query)) {
      return true;
    }
    for (const tab of snapshot.tabs|| []) {
      const title = (tab.title || '').toLowerCase();
      const url = (tab.url || '').toLowerCase();
      if (title.includes(query) || url.includes(query)) {
        return true;
      }
    }
    return false;
  }

  function updateFooter() {
    const totalTabs = allSnapshots.reduce((sum, snapshot) => {
      return sum + (snapshot.tabs ? snapshot.tabs.length : 0);
    }, 0);
    els.footerStats.textContent = `快照：${allSnapshots.length} 个 · 标签：${totalTabs} 个`;
  }

  function render() {
    const filtered = allSnapshots.filter(snapshot => snapshotMatches(snapshot, searchQuery));
    els.snapshotList.innerHTML = '';

    if (!allSnapshots.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '还没有快照，点击「保存当前窗口」创建一个。';
      els.snapshotList.appendChild(empty);
    } else if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '无匹配快照';
      els.snapshotList.appendChild(empty);
    } else {
      for (const snapshot of filtered) {
        const card = document.createElement('div');
        card.className = 'snapshot';

        const name = document.createElement('div');
        name.className = 'snapshot-name';
        name.textContent = snapshot.name || '未命名快照';
        name.title = '点击重命名';
        name.addEventListener('click', () => renameSnapshot(snapshot));
        card.appendChild(name);

        const meta = document.createElement('div');
        meta.className = 'snapshot-meta';
        meta.textContent = `${formatDateTime(snapshot.createdAt)} · ${(snapshot.tabs || []).length}个标签`;
        card.appendChild(meta);

        const preview = document.createElement('ul');
        preview.className = 'snapshot-preview';
        for (const tab of (snapshot.tabs || []).slice(0, 3)) {
          const item = document.createElement('li');
          item.textContent = tab.title || tab.url || '(无标题)';
          preview.appendChild(item);
        }
        card.appendChild(preview);

        const actions = document.createElement('div');
        actions.className = 'snapshot-actions';

        const restoreBtn = document.createElement('button');
        restoreBtn.className = 'btn btn-small btn-primary';
        restoreBtn.type = 'button';
        restoreBtn.textContent = '恢复';
        restoreBtn.addEventListener('click', () => restoreSnapshot(snapshot));
        actions.appendChild(restoreBtn);

        const exportBtn = document.createElement('button');
        exportBtn.className = 'btn btn-small';
        exportBtn.type = 'button';
        exportBtn.textContent = '导出Markdown';
        exportBtn.addEventListener('click', () => exportSnapshot(snapshot));
        actions.appendChild(exportBtn);

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'btn btn-small btn-danger';
        deleteBtn.type = 'button';
        deleteBtn.textContent = '删除';
        deleteBtn.addEventListener('click', () => deleteSnapshot(snapshot));
        actions.appendChild(deleteBtn);

        card.appendChild(actions);
        els.snapshotList.appendChild(card);
      }
    }

    updateFooter();
  }

  els.saveBtn.addEventListener('click', guard(saveCurrentWindow));
  els.dedupeBtn.addEventListener('click', guard(dedupeCurrentWindow));
  els.searchInput.addEventListener('input', () => {
    searchQuery = els.searchInput.value.trim().toLowerCase();
    render();
  });

  await loadSnapshots();
  render();
});
