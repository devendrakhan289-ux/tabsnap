'use strict';

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const r = await chrome.storage.local.get('tabsnap_snapshots');
    if (!Array.isArray(r.tabsnap_snapshots)) {
      await chrome.storage.local.set({ tabsnap_snapshots: [] });
    }
  } catch (e) {}
});
