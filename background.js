/**
 * background.js - 后台服务脚本（Service Worker）
 * 
 * 职责：
 * 1. 键盘快捷键（Alt+N, Alt+S, 前后跳转）
 * 2. 右键菜单
 * 3. 笔记保存
 * 4. 数据迁移
 * 5. Side Panel 管理
 */

// ========== 工具函数 ==========

function getVideoId(url) {
  if (!url) return null;
  const match = url.match(/\/video\/(BV[\w]+|av\d+)/);
  if (!match) return null;
  try {
    const params = new URLSearchParams(new URL(url).search);
    const page = params.get('p');
    return page && page !== '1' ? `${match[1]}_p${page}` : match[1];
  } catch (e) { return match[1]; }
}

function formatTimestamp(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const pad = n => n.toString().padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function parseTags(content) {
  if (!content) return [];
  const matches = content.match(/#[^\s#]+/g);
  if (!matches) return [];
  return [...new Set(matches.map(t => t.substring(1)))];
}

// ========== 数据迁移 ==========

async function migrateOldNotes() {
  try {
    const result = await chrome.storage.local.get(['notes', 'videoIndex']);
    if (result.videoIndex || !result.notes || result.notes.length === 0) return;
    console.log(`[B站笔记] 迁移 ${result.notes.length} 条旧格式笔记...`);

    const videoMap = {};
    const videoIndex = [];
    result.notes.forEach(note => {
      const videoId = getVideoId(note.videoUrl) || 'unknown';
      if (!videoMap[videoId]) {
        videoMap[videoId] = { videoId, videoTitle: note.videoTitle || '', videoUrl: note.videoUrl || '', notes: [] };
        videoIndex.push(videoId);
      }
      videoMap[videoId].notes.push({
        id: `note_${note.id || Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        videoId, videoTitle: note.videoTitle || '', timestamp: note.timestamp || 0,
        formattedTime: formatTimestamp(note.timestamp || 0), content: note.content || '',
        screenshot: note.screenshot || null, tags: parseTags(note.content), createdAt: note.createdAt || Date.now()
      });
    });

    const saveData = { videoIndex };
    Object.keys(videoMap).forEach(id => { saveData[`video_${id}`] = videoMap[id]; });
    await chrome.storage.local.set(saveData);
    await chrome.storage.local.remove('notes');
    console.log(`[B站笔记] 迁移完成`);
  } catch (error) { console.error('[B站笔记] 迁移失败:', error); }
}

migrateOldNotes();

// ========== 安装/更新 ==========

chrome.runtime.onInstalled.addListener(() => {
  migrateOldNotes();

  // 注册右键菜单
  chrome.contextMenus.create({
    id: 'bilibili-add-note',
    title: 'B站笔记 - 在此处添加笔记',
    contexts: ['page', 'video'],
    documentUrlPatterns: ['*://*.bilibili.com/*']
  });

  // 启用 Side Panel
  try {
    chrome.sidePanel.setOptions({ path: 'sidepanel.html', enabled: true });
  } catch (e) {}
});

// ========== 右键菜单处理 ==========

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'bilibili-add-note' && tab && tab.id) {
    chrome.tabs.sendMessage(tab.id, { action: 'openNoteInput' }).catch(() => {});
  }
});

// ========== 快捷键处理 ==========

async function checkPluginLoaded(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => window.BILIBILI_NOTE_PLUGIN_LOADED === true
    });
    return results && results[0] && results[0].result === true;
  } catch (error) { return false; }
}

async function ensureContentScript(tab) {
  if (!tab || !tab.id || !tab.url || !tab.url.includes('bilibili.com')) return false;

  const isLoaded = await checkPluginLoaded(tab.id);
  if (!isLoaded) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content/screenshot.js', 'content/noteUI.js', 'content/content.js']
      });
      await new Promise(resolve => setTimeout(resolve, 150));
    } catch (e) { return false; }
  }
  return true;
}

chrome.commands.onCommand.addListener((command) => {
  chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
    const tab = tabs[0];
    if (!tab || !tab.url || !tab.url.includes('bilibili.com')) return;

    await ensureContentScript(tab);

    const actionMap = {
      'open-note-input': 'openNoteInput',
      'quick-screenshot': 'quickScreenshot',
      'jump-prev-note': 'jumpPrevNote',
      'jump-next-note': 'jumpNextNote'
    };

    const action = actionMap[command];
    if (action) {
      chrome.tabs.sendMessage(tab.id, { action }).catch(() => {});
    }
  });
});

// ========== 消息处理 ==========

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'saveNote') {
    handleSaveNote(message.note, sendResponse);
    return true;
  }
});

// ========== 笔记保存 ==========

async function handleSaveNote(note, callback) {
  try {
    const videoId = note.videoId || getVideoId(note.videoUrl) || 'unknown';
    const key = `video_${videoId}`;

    const result = await chrome.storage.local.get([key, 'videoIndex']);
    const videoData = result[key] || {
      videoId, videoTitle: note.videoTitle || '', videoUrl: note.videoUrl || '', notes: []
    };

    if (note.videoTitle) videoData.videoTitle = note.videoTitle;
    if (note.videoUrl) videoData.videoUrl = note.videoUrl;

    const newNote = {
      id: `note_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      videoId, videoTitle: note.videoTitle || videoData.videoTitle,
      timestamp: note.timestamp || 0,
      formattedTime: note.formattedTime || formatTimestamp(note.timestamp || 0),
      content: note.content || '', screenshot: note.screenshot || null,
      tags: parseTags(note.content), createdAt: note.createdAt || Date.now()
    };

    videoData.notes.push(newNote);

    const videoIndex = result.videoIndex || [];
    if (!videoIndex.includes(videoId)) videoIndex.push(videoId);

    await chrome.storage.local.set({ [key]: videoData, videoIndex });
    if (callback) callback({ success: true });
  } catch (error) {
    console.error('[B站笔记] 保存失败:', error);
    if (callback) callback({ success: false, error: error.message });
  }
}
