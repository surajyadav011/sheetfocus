importScripts('shared/config.js');

const { DEFAULT_SETTINGS, sanitizeSettings } = globalThis.FocusCellConfig;

const STORAGE_AREA = chrome.storage.sync || chrome.storage.local;
const STORAGE_AREA_NAME = chrome.storage.sync ? 'sync' : 'local';

async function getSettings() {
  return new Promise((resolve) => {
    STORAGE_AREA.get(null, (data) => {
      void chrome.runtime.lastError;
      resolve(sanitizeSettings(data && Object.keys(data).length ? data : DEFAULT_SETTINGS));
    });
  });
}

function updateBadge(settings) {
  if (!settings.extensionEnabled) {
    chrome.action.setBadgeText({ text: 'OFF' });
    chrome.action.setBadgeBackgroundColor({ color: '#475569' });
    chrome.action.setBadgeTextColor?.({ color: '#f1f5f9' });
  } else if (settings.focusActive) {
    chrome.action.setBadgeText({ text: 'ON' });
    chrome.action.setBadgeBackgroundColor({ color: settings.color || '#10b981' });
    chrome.action.setBadgeTextColor?.({ color: '#ffffff' });
  } else if (settings.autoColorEnabled) {
    chrome.action.setBadgeText({ text: 'AUTO' });
    chrome.action.setBadgeBackgroundColor({ color: settings.autoColorHex || '#3b82f6' });
    chrome.action.setBadgeTextColor?.({ color: '#ffffff' });
  } else {
    chrome.action.setBadgeText({ text: '' });
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await new Promise((resolve) => {
    STORAGE_AREA.get(null, (data) => {
      void chrome.runtime.lastError;
      resolve(data);
    });
  });
  const merged = sanitizeSettings({ ...DEFAULT_SETTINGS, ...(existing || {}) });
  STORAGE_AREA.set(merged, () => {
    void chrome.runtime.lastError;
    updateBadge(merged);
  });
});

chrome.runtime.onStartup.addListener(async () => {
  const settings = await getSettings();
  updateBadge(settings);
});

chrome.storage.onChanged.addListener(async (_changes, areaName) => {
  if (areaName !== STORAGE_AREA_NAME) return;
  const settings = await getSettings();
  updateBadge(settings);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === 'FOCUS_CELL_BADGE_SYNC') {
    const settings = sanitizeSettings(message.settings);
    updateBadge(settings);
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
