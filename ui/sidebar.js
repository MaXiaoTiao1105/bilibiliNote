/**
 * sidebar.js - 侧边栏主控制器（Popup / Side Panel）
 * 
 * 协调所有 UI 模块：stats, toc, tags, timeline, search, videoList, export
 */

document.addEventListener('DOMContentLoaded', () => initSidebar());

// ========== 全局状态 ==========

let currentVideoId = null;
let currentNotes = [];
let activeTag = null;
let searchKeyword = '';
let viewMode = 'current';       // 'current' | 'all' | 'videoList'
let exportedContent = '';
let exportFormat = 'html';

// ========== 初始化 ==========

async function initSidebar() {
  await migrateOldNotes();
  await updateVideoInfo();
  await loadAndRender();
  bindSidebarEvents();
  window.addEventListener('focus', () => loadAndRender());
}

// ========== 视频信息 ==========

function updateVideoInfo() {
  return new Promise(resolve => {
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0] && tabs[0].url && tabs[0].url.includes('bilibili.com')) {
          currentVideoId = getVideoId(tabs[0].url);
          const fallbackTitle = tabs[0].title || 'B站视频';
          const el = document.getElementById('currentVideo');
          el.textContent = fallbackTitle.length > 30 ? fallbackTitle.substring(0, 30) + '…' : fallbackTitle;
          el.title = fallbackTitle;

          chrome.tabs.sendMessage(tabs[0].id, { action: 'getVideoInfo' })
            .then(response => {
              if (response && response.videoTitle) {
                const title = response.videoTitle;
                el.textContent = title.length > 30 ? title.substring(0, 30) + '…' : title;
                el.title = title;
              }
              resolve();
            })
            .catch(() => resolve());
        } else {
          document.getElementById('currentVideo').textContent = '未在B站页面';
          viewMode = 'all';
          updateViewToggle();
          resolve();
        }
      });
    } catch (e) { resolve(); }
  });
}

// ========== 数据加载与渲染 ==========

async function loadAndRender() {
  let notes = [];

  if (viewMode === 'videoList') {
    // 视频列表模式
    const allVideos = await getAllVideoNotes();
    renderVideoList(document.getElementById('timeline'), allVideos, (videoId) => {
      currentVideoId = videoId;
      viewMode = 'current';
      updateViewToggle();
      loadAndRender();
    });
    // 统计用全部笔记
    notes = allVideos.flatMap(v => v.notes);
    renderStats(document.getElementById('statsPanel'), notes);
    document.getElementById('tocPanel').style.display = 'none';
    document.getElementById('tagFilter').style.display = 'none';
    document.getElementById('totalNotes').textContent = notes.length;
    // 通知进度条标记
    _sendNoteTimestamps([]);
    return;
  }

  if (viewMode === 'current' && currentVideoId) {
    const videoData = await getVideoNotes(currentVideoId);
    notes = videoData ? videoData.notes : [];
  } else {
    const allVideos = await getAllVideoNotes();
    notes = allVideos.flatMap(v => v.notes);
  }

  currentNotes = notes;
  activeTag = null;
  searchKeyword = '';
  const searchInput = document.querySelector('#searchInput');
  if (searchInput) searchInput.value = '';

  renderAll(notes);

  // 更新进度条标记
  if (viewMode === 'current' && currentVideoId) {
    _sendNoteTimestamps(notes.map(n => n.timestamp));
  }
}

function renderAll(notes) {
  renderStats(document.getElementById('statsPanel'), notes);
  renderTOC(document.getElementById('tocPanel'), notes, jumpToTimestamp);

  renderTagFilter(document.getElementById('tagFilter'), currentNotes, (tag) => {
    activeTag = tag;
    _renderFilteredTimeline();
  });

  _renderFilteredTimeline();
  document.getElementById('totalNotes').textContent = notes.length;
}

/**
 * 根据当前标签和搜索词筛选并渲染时间轴
 */
function _renderFilteredTimeline() {
  let filtered = currentNotes;
  if (activeTag) filtered = filterNotesByTag(filtered, activeTag);
  if (searchKeyword) filtered = searchNotes(filtered, searchKeyword);
  renderTimeline(document.getElementById('timeline'), filtered, jumpToTimestamp, handleDeleteNote, handleEditNote);
}

/**
 * 向内容脚本发送笔记时间戳列表（用于进度条标记）
 */
function _sendNoteTimestamps(timestamps) {
  try {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0] && tabs[0].url && tabs[0].url.includes('bilibili.com')) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'updateNoteMarkers', timestamps }).catch(() => {});
      }
    });
  } catch (e) {}
}

// ========== 事件绑定 ==========

function bindSidebarEvents() {
  document.getElementById('refreshBtn').addEventListener('click', () => loadAndRender());

  document.getElementById('viewToggle').addEventListener('click', () => {
    if (viewMode === 'current') viewMode = 'all';
    else if (viewMode === 'all') viewMode = 'videoList';
    else viewMode = 'current';
    updateViewToggle();
    loadAndRender();
  });

  document.getElementById('openNoteBtn').addEventListener('click', () => openNoteInput());
  document.getElementById('exportBtn').addEventListener('click', () => showExportModal());
  document.getElementById('clearAllBtn').addEventListener('click', () => showModal('confirmModal'));
  document.getElementById('cancelDeleteBtn').addEventListener('click', () => hideModal('confirmModal'));
  document.getElementById('confirmDeleteBtn').addEventListener('click', () => clearAllNotes());
  document.getElementById('copyBtn').addEventListener('click', () => copyToClipboard());
  document.getElementById('downloadBtn').addEventListener('click', () => downloadFile());
  document.getElementById('settingsBtn').addEventListener('click', () => showPathSettings());

  // Side Panel 按钮（如果存在）
  const sidePanelBtn = document.getElementById('openSidePanelBtn');
  if (sidePanelBtn) {
    sidePanelBtn.addEventListener('click', async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab) await chrome.sidePanel.open({ tabId: tab.id });
        window.close();
      } catch (e) { toast('打开侧边栏失败'); }
    });
  }

  // 导出格式切换
  document.querySelectorAll('input[name="exportFormat"]').forEach(radio => {
    radio.addEventListener('change', (e) => { exportFormat = e.target.value; });
  });

  // 搜索栏
  renderSearchBar(document.getElementById('searchBar'), (keyword) => {
    searchKeyword = keyword;
    if (keyword && viewMode === 'current') {
      // 搜索时自动切换到全部模式以搜索所有笔记
    }
    _renderFilteredTimeline();
  });

  // 通用模态框关闭
  document.querySelectorAll('.close-modal-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const overlay = e.target.closest('.modal-overlay');
      if (overlay) overlay.classList.remove('active');
    });
  });
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.classList.remove('active');
    });
  });
}

function updateViewToggle() {
  const btn = document.getElementById('viewToggle');
  if (viewMode === 'current') { btn.textContent = '全部'; btn.title = '查看所有视频笔记'; }
  else if (viewMode === 'all') { btn.textContent = '列表'; btn.title = '视频学习列表'; }
  else { btn.textContent = '当前'; btn.title = '只看当前视频'; }
}

// ========== 操作处理 ==========

function jumpToTimestamp(timestamp) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].url && tabs[0].url.includes('bilibili.com')) {
      chrome.tabs.sendMessage(tabs[0].id, { action: 'jumpToTimestamp', timestamp }).catch(() => toast('跳转失败'));
    } else { toast('请先打开B站视频页面'); }
  });
}

function openNoteInput() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].url && tabs[0].url.includes('bilibili.com')) {
      chrome.tabs.sendMessage(tabs[0].id, { action: 'openNoteInput' }).catch(() => toast('请在B站视频页面使用'));
    } else { toast('请先打开B站视频页面'); }
  });
}

async function handleDeleteNote(videoId, noteId) {
  const success = await deleteNoteFromStorage(videoId, noteId);
  if (success) { await loadAndRender(); toast('已删除'); }
  else toast('删除失败');
}

async function handleEditNote(videoId, noteId, newContent) {
  const success = await updateNoteInStorage(videoId, noteId, { content: newContent });
  if (success) { await loadAndRender(); toast('已更新'); }
  else toast('更新失败');
}

async function clearAllNotes() {
  await clearAllNotesFromStorage();
  await loadAndRender();
  hideModal('confirmModal');
  toast('已全部清空');
}

// ========== 导出功能 ==========

async function showExportModal() {
  const allVideos = await getAllVideoNotes();
  if (allVideos.length === 0 || allVideos.every(v => v.notes.length === 0)) {
    toast('暂无笔记可导出'); return;
  }

  const totalNotes = allVideos.reduce((sum, v) => sum + v.notes.length, 0);
  const textarea = document.getElementById('markdownContent');
  textarea.value = `共 ${totalNotes} 条笔记，${allVideos.length} 个视频。\n\n选择导出格式，点击下方按钮操作。`;

  // 预生成两种格式
  exportedContent = generateExportHTML(allVideos);
  exportFormat = 'html';

  // 保存数据引用以便切换格式时使用
  window._exportVideoData = allVideos;

  showModal('exportModal');
}

function _getExportContent() {
  const allVideos = window._exportVideoData;
  if (!allVideos) return exportedContent;
  if (exportFormat === 'markdown') return generateExportMarkdown(allVideos);
  if (exportFormat === 'json') return JSON.stringify(exportAllDataSync(allVideos), null, 2);
  return generateExportHTML(allVideos);
}

// 同步版数据导出（用于导出面板）
function exportAllDataSync(allVideos) {
  return { version: '2.0', exportedAt: Date.now(), videos: allVideos };
}

async function copyToClipboard() {
  const content = _getExportContent();
  if (!content) { toast('无内容'); return; }
  try {
    await navigator.clipboard.writeText(content);
    toast('已复制到剪贴板');
  } catch (e) {
    const ta = document.getElementById('markdownContent');
    ta.value = content;
    ta.select();
    document.execCommand('copy');
    toast('已复制');
  }
}

// ========== 下载 ==========

async function getDownloadPath() {
  try { const r = await chrome.storage.local.get('downloadPath'); return r.downloadPath || ''; }
  catch (e) { return ''; }
}

async function saveDownloadPath(path) {
  try { await chrome.storage.local.set({ downloadPath: path }); } catch (e) {}
}

async function downloadFile() {
  const content = _getExportContent();
  if (!content) { toast('请先导出笔记'); return; }

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const ext = exportFormat === 'markdown' ? 'md' : exportFormat === 'json' ? 'json' : 'html';
  const mime = exportFormat === 'markdown' ? 'text/markdown' : exportFormat === 'json' ? 'application/json' : 'text/html';
  const filename = `bilibili-notes-${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.${ext}`;

  try {
    const savePath = await getDownloadPath();
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const opts = { url, filename, saveAs: false, conflictAction: 'uniquify' };
    if (savePath && savePath.trim()) {
      let p = savePath.trim().replace(/\\/g, '/');
      if (!p.endsWith('/')) p += '/';
      opts.filename = p + filename;
    }
    chrome.downloads.download(opts, () => {
      URL.revokeObjectURL(url);
      if (chrome.runtime.lastError) { fallbackDownload(content, filename, mime); return; }
      toast('下载已开始');
    });
  } catch (e) { fallbackDownload(content, filename, mime); }
}

function fallbackDownload(content, filename, mime) {
  const blob = new Blob([content], { type: `${mime || 'text/html'};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.style.display = 'none';
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
  toast('正在下载…');
}

// ========== 路径 & 数据管理设置 ==========

function showPathSettings() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay active';
  overlay.innerHTML = `
    <div class="modal" style="max-width:360px">
      <div class="modal-head"><span>设置</span><button class="modal-close" id="closeSettings">&times;</button></div>
      <div class="modal-body">
        <label style="display:block;font-size:12px;font-weight:500;margin-bottom:6px;color:var(--text2);">下载保存路径</label>
        <input type="text" id="pathInput" style="width:100%;padding:8px 10px;border:1px solid var(--border);border-radius:8px;font-size:12px;font-family:inherit;" placeholder="留空使用默认位置">
        <p style="font-size:11px;color:var(--text3);margin-top:6px;">如 D:/bilibilnote/</p>
        <hr style="margin:14px 0;border:none;border-top:1px solid var(--border);">
        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:8px;color:var(--text2);">数据管理</label>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary btn-sm" id="backupDataBtn" style="flex:1">备份数据</button>
          <button class="btn btn-secondary btn-sm" id="restoreDataBtn" style="flex:1">恢复数据</button>
        </div>
        <input type="file" id="restoreFileInput" accept=".json" style="display:none">
      </div>
      <div class="modal-foot">
        <button class="btn btn-secondary btn-sm" id="cancelSettings">取消</button>
        <button class="btn btn-primary btn-sm" id="saveSettings">保存路径</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  getDownloadPath().then(p => { document.getElementById('pathInput').value = p; });

  const close = () => overlay.remove();
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  overlay.querySelector('#closeSettings').addEventListener('click', close);
  overlay.querySelector('#cancelSettings').addEventListener('click', close);
  overlay.querySelector('#saveSettings').addEventListener('click', async () => {
    let path = document.getElementById('pathInput').value.trim();
    if (path && !path.endsWith('/') && !path.endsWith('\\')) path += '/';
    await saveDownloadPath(path);
    toast('路径已保存'); close();
  });

  // 数据备份
  overlay.querySelector('#backupDataBtn').addEventListener('click', async () => {
    const data = await exportAllDataAsJSON();
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    a.href = url;
    a.download = `bilibili-notes-backup-${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('备份已下载');
  });

  // 数据恢复
  const fileInput = overlay.querySelector('#restoreFileInput');
  overlay.querySelector('#restoreDataBtn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const result = await importDataFromJSON(data, 'merge');
      toast(`导入完成：${result.imported} 条新增，${result.skipped} 条跳过`);
      await loadAndRender();
      close();
    } catch (err) {
      toast('导入失败：' + err.message);
    }
  });
}

// ========== 工具函数 ==========

function showModal(id) { document.getElementById(id).classList.add('active'); }
function hideModal(id) { document.getElementById(id).classList.remove('active'); }

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => { if (el.parentNode) el.remove(); }, 1800);
}
