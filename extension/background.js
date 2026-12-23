// Listens to the browser, keeps the tree up to date and saves it on this computer.
import * as T from './tracker.js';
import { DEFAULTS, emptyState } from './map/model.js';

const MAP = chrome.runtime.getURL('map/map.html');
const isMap = (tab) => (tab.pendingUrl || tab.url || '').startsWith(MAP);
const later = (ms) => new Promise((done) => setTimeout(done, ms));

let state = null;
let queue = Promise.resolve();

const realTabs = async () => (await chrome.tabs.query({ windowType: 'normal' })).filter((t) => !t.incognito && !isMap(t));

async function start() {
  const { state: saved } = await chrome.storage.local.get('state');
  state = saved?.version === 1 ? { ...emptyState(), ...saved, settings: { ...DEFAULTS, ...saved.settings } } : emptyState();
  const { alive } = await chrome.storage.session.get('alive');
  if (!alive) { T.forgetTabIds(state); await chrome.storage.session.set({ alive: true }); setTimeout(settle, 15000); }
  T.reconcile(state, await realTabs());
}

/** Runs changes one at a time, so quick bursts of tab events cannot overwrite each other. */
function change(fn) {
  const run = async () => {
    try {
      if (!state) await start();
      const result = await fn();
      T.followPlan(state);
      await chrome.storage.local.set({ state });
      return result;
    } catch (error) { console.error('Warren could not record a change:', error); return undefined; }
  };
  queue = queue.then(run, run);
  return queue;
}
const settle = () => change(async () => T.reconcile(state, await realTabs(), { settle: true }));

async function tracked(tab) {
  if (tab.incognito || isMap(tab)) return false;
  // The tab may have closed while this waited its turn. Never add a card for a tab that is gone.
  if (!await chrome.tabs.get(tab.id).catch(() => null)) return false;
  const win = await chrome.windows.get(tab.windowId).catch(() => null);
  return win?.type === 'normal';
}

/* ---------- Tabs ---------- */
const sources = new Map(); // new tab -> the tab whose link opened it
chrome.webNavigation.onCreatedNavigationTarget.addListener(({ tabId, sourceTabId }) => {
  sources.set(tabId, sourceTabId); if (sources.size > 200) sources.delete(sources.keys().next().value);
  change(() => T.connect(state, tabId, sourceTabId));
});
chrome.tabs.onCreated.addListener(async (tab) => {
  const from = before.get(tab.windowId);
  const group = await change(async () => {
    if (!await tracked(tab)) return null;
    const node = T.addTab(state, tab, sources.get(tab.id) ?? null); if (!state.batch) return null;
    return T.returnedFromBatch(state, node, await closedUrls()) ? T.startReturn(state) : null;
  });
  // Cmd+Shift+T reopened one tab of a group that was closed together: bring the others too.
  if (group) { const map = from && await chrome.tabs.get(from).catch(() => null); await bringBack(group, map && isMap(map) ? map.id : tab.id); }
});
chrome.tabs.onUpdated.addListener((id, info, tab) => {
  if (info.url || info.title || info.status || info.favIconUrl) change(async () => {
    if (isMap(tab)) { if (T.nodeForTab(state, id)) T.removeTab(state, id, false); return; }
    if (!T.updateTab(state, tab) && await tracked(tab)) T.addTab(state, tab, sources.get(id) ?? null);
  });
  if (info.status === 'complete' && tab.active) preview(tab.id);
});
chrome.tabs.onRemoved.addListener((id, { isWindowClosing }) => change(async () => {
  const node = T.nodeForTab(state, id)?.node; const also = T.removeTab(state, id, isWindowClosing);
  if (node && !isWindowClosing) await chrome.storage.local.remove(`shot:${node.id}`);
  if (also.length) chrome.tabs.remove(also).catch(() => {});
}));
chrome.tabs.onAttached.addListener((id) => change(async () => { const tab = await chrome.tabs.get(id).catch(() => null); if (tab && await tracked(tab)) T.moveTab(state, tab); }));
chrome.tabs.onReplaced.addListener((added, removed) => change(() => T.replaceTab(state, added, removed)));
chrome.tabs.onActivated.addListener(({ tabId }) => {
  change(() => { const at = T.nodeForTab(state, tabId); if (at) at.space.active = at.node.id; });
  preview(tabId);
});
chrome.windows.onCreated.addListener(async () => { await later(1500); await change(async () => T.reconcile(state, await realTabs())); setTimeout(settle, 13000); }, { windowTypes: ['normal'] });
chrome.runtime.onStartup.addListener(() => change(() => {}));
chrome.runtime.onInstalled.addListener(() => settle());

/* ---------- Bringing closed tabs back ---------- */
const before = new Map(); // window -> the tab that was in front until now
chrome.tabs.onActivated.addListener(({ tabId, windowId }) => { setTimeout(() => before.set(windowId, tabId), 400); });
const closedUrls = async () => (await chrome.sessions.getRecentlyClosed()).filter((s) => s.tab).map((s) => s.tab.url);
async function bringBack({ windowId, urls }, endOn) {
  const missing = [...urls];
  for (const { tab } of await chrome.sessions.getRecentlyClosed()) {
    const i = tab ? missing.indexOf(tab.url) : -1; if (i < 0) continue;
    missing.splice(i, 1); await chrome.sessions.restore(tab.sessionId).catch(() => missing.push(tab.url));
  }
  // The browser remembers only the last 25 closed tabs. Open the others by address.
  for (const url of missing) await chrome.tabs.create({ url, windowId, active: false }).catch(() => {});
  await chrome.tabs.update(endOn, { active: true }).catch(() => {});
}

/* ---------- Previews: only when switched on, only of the tab on screen ---------- */
async function preview(tabId) {
  await later(900);
  if (!(await chrome.storage.local.get('state')).state?.settings.previews) return;
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.active || tab.incognito || tab.status !== 'complete' || !/^https?:/.test(tab.url ?? '')) return;
    const shot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 70 });
    // The person may have switched tabs while the picture was taken.
    const now = await chrome.tabs.get(tabId); if (!now.active || now.url !== tab.url) return;
    const image = await createImageBitmap(await (await fetch(shot)).blob());
    const w = 800; const h = 416; const k = Math.max(w / image.width, h / image.height);
    const canvas = new OffscreenCanvas(w, h); canvas.getContext('2d').drawImage(image, (w - image.width * k) / 2, 0, image.width * k, image.height * k);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.7 })).arrayBuffer());
    let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    await change(async () => { const at = T.nodeForTab(state, tabId); if (at) await chrome.storage.local.set({ [`shot:${at.node.id}`]: `data:image/jpeg;base64,${btoa(text)}` }); });
  } catch { /* Some pages, like the extension store, do not allow pictures. */ }
}
async function clearPreviews() {
  const all = await chrome.storage.local.get(null);
  await chrome.storage.local.remove(Object.keys(all).filter((k) => k.startsWith('shot:')));
}

/* ---------- The map ---------- */
chrome.action.onClicked.addListener(async (tab) => {
  const open = (await chrome.tabs.query({ windowId: tab.windowId })).find(isMap);
  if (open) await chrome.tabs.update(open.id, { active: true });
  else await chrome.tabs.create({ url: MAP, windowId: tab.windowId, index: 0 });
});

const requests = {
  async ready() { return true; },
  move({ places }) { for (const [id, x, y] of places) { const at = T.nodeById(state, id); if (at && Number.isFinite(x) && Number.isFinite(y)) Object.assign(at.node, { x, y }); } },
  closing({ ids }) { T.rememberBatch(state, ids); },
  undo() { return T.startReturn(state); },
  fold({ id, folded }) { const at = T.nodeById(state, id); if (at) at.node.folded = !!folded; },
  space({ id, name, look }) { const s = state.spaces.find((x) => x.id === id); if (!s) return; if (name !== undefined) s.name = String(name).slice(0, 40); if (look !== undefined) s.look = look; },
  async settings({ values }) {
    for (const k of Object.keys(DEFAULTS)) if (k in values) state.settings[k] = values[k];
    if (values.previews === false) await clearPreviews();
  },
};
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(MAP) || !Object.hasOwn(requests, message.type)) return false;
  change(() => requests[message.type](message)).then(async (result) => { if (message.type === 'undo' && result) await bringBack(result, sender.tab.id); reply(true); });
  return true;
});
