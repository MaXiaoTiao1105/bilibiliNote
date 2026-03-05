// popup.js - B站笔记弹出窗口
document.addEventListener('DOMContentLoaded', () => init());

async function init() {
    updateVideoInfo();
    loadNotes();
    bindEvents();
    window.addEventListener('focus', () => loadNotes());
}

// ========== 事件绑定 ==========
function bindEvents() {
    document.getElementById('refreshBtn').addEventListener('click', () => loadNotes());
    document.getElementById('exportBtn').addEventListener('click', () => showExportModal());
    document.getElementById('settingsBtn').addEventListener('click', () => showPathSettings());
    document.getElementById('openNoteBtn').addEventListener('click', () => openNoteInput());
    document.getElementById('clearAllBtn').addEventListener('click', () => showModal('confirmModal'));
    document.getElementById('cancelDeleteBtn').addEventListener('click', () => hideModal('confirmModal'));
    document.getElementById('confirmDeleteBtn').addEventListener('click', () => clearAllNotes());
    document.getElementById('copyBtn').addEventListener('click', () => copyToClipboard());
    document.getElementById('downloadBtn').addEventListener('click', () => downloadFile());

    // 关闭模态框按钮（通用）
    document.querySelectorAll('.close-modal-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const overlay = e.target.closest('.modal-overlay');
            if (overlay) overlay.classList.remove('active');
        });
    });

    // 点击遮罩层关闭
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) overlay.classList.remove('active');
        });
    });
}

// ========== 视频信息 ==========
function updateVideoInfo() {
    try {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0] && tabs[0].url && tabs[0].url.includes('bilibili.com')) {
                chrome.tabs.sendMessage(tabs[0].id, { action: 'getVideoInfo' })
                    .then((response) => {
                        if (response) {
                            const el = document.getElementById('currentVideo');
                            const title = response.videoTitle || '未知视频';
                            el.textContent = title.length > 36 ? title.substring(0, 36) + '…' : title;
                            el.title = title;
                        }
                    })
                    .catch(() => {});
            } else {
                document.getElementById('currentVideo').textContent = '未在B站页面';
            }
        });
    } catch (e) {}
}

// ========== 加载笔记 ==========
function loadNotes() {
    chrome.runtime.sendMessage({ action: 'getNotes' }, (response) => {
        if (response && response.success) {
            renderNotes(response.notes);
            document.getElementById('totalNotes').textContent = response.notes.length;
        } else {
            renderNotes([]);
            document.getElementById('totalNotes').textContent = '0';
        }
    });
}

// ========== 渲染笔记 ==========
function renderNotes(notes) {
    const list = document.getElementById('notesList');
    if (!list) return;

    if (notes.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="#ccc" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                <p>暂无笔记</p>
                <p class="hint">在B站视频页面按 <kbd>Alt+N</kbd> 开始记录</p>
            </div>
        `;
        return;
    }

    notes.sort((a, b) => b.createdAt - a.createdAt);
    list.innerHTML = notes.map(note => createNoteCard(note)).join('');
    bindNoteEvents();
}

function createNoteCard(note) {
    const ts = formatTimestamp(note.timestamp);
    const date = new Date(note.createdAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    const videoTitle = note.videoTitle || '';
    const shortTitle = videoTitle.length > 32 ? videoTitle.substring(0, 32) + '…' : videoTitle;

    let screenshotHtml = '';
    if (note.screenshot) {
        const clean = note.screenshot.replace(/\s/g, '');
        screenshotHtml = `<div class="note-screenshot"><img src="data:image/jpeg;base64,${clean}" alt="截图" loading="lazy"></div>`;
    }

    return `
        <div class="note-card" data-id="${note.id}">
            <div class="note-card-top">
                <div class="note-card-top-left">
                    <button class="ts-badge" data-timestamp="${note.timestamp}">${ts}</button>
                    <span class="note-date">${date}</span>
                </div>
                <button class="note-del" data-id="${note.id}" title="删除">&times;</button>
            </div>
            ${shortTitle ? `<div class="note-video-title" title="${esc(videoTitle)}">${esc(shortTitle)}</div>` : ''}
            <div class="note-body">${esc(note.content)}</div>
            ${screenshotHtml}
        </div>
    `;
}

function bindNoteEvents() {
    document.querySelectorAll('.ts-badge').forEach(btn => {
        btn.addEventListener('click', (e) => {
            jumpToTimestamp(parseFloat(e.currentTarget.dataset.timestamp));
        });
    });
    document.querySelectorAll('.note-del').forEach(btn => {
        btn.addEventListener('click', (e) => {
            deleteNote(parseFloat(e.currentTarget.dataset.id));
        });
    });
}

// ========== 跳转时间戳 ==========
function jumpToTimestamp(timestamp) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0] && tabs[0].url && tabs[0].url.includes('bilibili.com')) {
            chrome.tabs.sendMessage(tabs[0].id, { action: 'jumpToTimestamp', timestamp })
                .catch(() => toast('跳转失败，请在B站视频页面使用'));
        } else {
            toast('请先打开B站视频页面');
        }
    });
}

// ========== 删除 / 清空 ==========
function deleteNote(noteId) {
    chrome.runtime.sendMessage({ action: 'deleteNote', noteId }, (response) => {
        if (response && response.success) {
            loadNotes();
            toast('已删除');
        }
    });
}

function clearAllNotes() {
    chrome.storage.local.set({ notes: [] }, () => {
        loadNotes();
        hideModal('confirmModal');
        toast('已全部清空');
    });
}

// ========== 打开笔记输入框 ==========
function openNoteInput() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0] && tabs[0].url && tabs[0].url.includes('bilibili.com')) {
            chrome.tabs.sendMessage(tabs[0].id, { action: 'openNoteInput' })
                .catch(() => toast('请在B站视频页面使用'));
        } else {
            toast('请先打开B站视频页面');
        }
    });
}

// ========== 导出 ==========

// 当前导出的 html 内容缓存
let exportedHTML = '';

function showExportModal() {
    chrome.runtime.sendMessage({ action: 'exportNotes' }, (response) => {
        if (response && response.success) {
            if (response.empty) {
                toast('暂无笔记可导出');
                return;
            }
            exportedHTML = response.html || '';
            // 在预览框中显示纯文本摘要
            const textarea = document.getElementById('markdownContent');
            textarea.value = `共 ${response.noteCount} 条笔记，导出格式为 HTML（含内嵌截图）。\n\n点击「下载文件」保存到本地，或点击「复制内容」复制 HTML 源码。`;
            showModal('exportModal');
        } else {
            toast('导出失败');
        }
    });
}

async function copyToClipboard() {
    if (!exportedHTML) { toast('无内容'); return; }
    try {
        await navigator.clipboard.writeText(exportedHTML);
        toast('已复制到剪贴板');
    } catch (e) {
        // fallback
        const ta = document.getElementById('markdownContent');
        ta.value = exportedHTML;
        ta.select();
        document.execCommand('copy');
        toast('已复制');
    }
}

// ========== 下载逻辑 ==========
async function getDownloadPath() {
    try {
        const result = await chrome.storage.local.get('downloadPath');
        return result.downloadPath || 'D:/bilibilnote/';
    } catch (e) {
        return 'D:/bilibilnote/';
    }
}

async function saveDownloadPath(path) {
    try { await chrome.storage.local.set({ downloadPath: path }); } catch (e) {}
}

async function downloadFile() {
    if (!exportedHTML) {
        toast('请先导出笔记');
        return;
    }

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const filename = `bilibili-notes-${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.html`;

    try {
        const savePath = await getDownloadPath();
        const blob = new Blob([exportedHTML], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);

        const opts = { url, filename, saveAs: false, conflictAction: 'uniquify' };
        if (savePath && savePath.trim()) {
            let p = savePath.trim().replace(/\\/g, '/');
            if (!p.endsWith('/')) p += '/';
            opts.filename = p + filename;
        }

        chrome.downloads.download(opts, (downloadId) => {
            URL.revokeObjectURL(url);
            if (chrome.runtime.lastError) {
                // fallback
                fallbackDownload(exportedHTML, filename);
                return;
            }
            toast('下载已开始');
        });
    } catch (e) {
        fallbackDownload(exportedHTML, filename);
    }
}

function fallbackDownload(content, filename) {
    const blob = new Blob([content], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
    toast('正在下载…');
}

// ========== 设置路径 ==========
function showPathSettings() {
    // 创建模态框
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';
    overlay.innerHTML = `
        <div class="modal modal-sm" style="max-width:340px">
            <div class="modal-head">
                <span>保存设置</span>
                <button class="modal-close" id="closeSettings">&times;</button>
            </div>
            <div class="modal-body">
                <label style="display:block; font-size:12px; font-weight:500; margin-bottom:6px; color:var(--text2);">下载保存路径</label>
                <input type="text" id="pathInput" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:8px; font-size:12px; font-family:inherit;" placeholder="如 D:/bilibilnote/">
                <p style="font-size:11px; color:var(--text3); margin-top:6px;">留空则使用浏览器默认下载位置</p>
            </div>
            <div class="modal-foot">
                <button class="btn btn-secondary btn-sm" id="cancelSettings">取消</button>
                <button class="btn btn-primary btn-sm" id="saveSettings">保存</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);

    getDownloadPath().then(p => {
        document.getElementById('pathInput').value = p;
    });

    const close = () => overlay.remove();
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    overlay.querySelector('#closeSettings').addEventListener('click', close);
    overlay.querySelector('#cancelSettings').addEventListener('click', close);
    overlay.querySelector('#saveSettings').addEventListener('click', async () => {
        let path = document.getElementById('pathInput').value.trim();
        if (path && !path.endsWith('/') && !path.endsWith('\\')) path += '/';
        await saveDownloadPath(path);
        toast('路径已保存');
        close();
    });
}

// ========== 工具函数 ==========
function showModal(id) {
    document.getElementById(id).classList.add('active');
}

function hideModal(id) {
    document.getElementById(id).classList.remove('active');
}

function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.remove(); }, 1800);
}

function formatTimestamp(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    const pad = n => n.toString().padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function esc(text) {
    if (!text) return '';
    const d = document.createElement('div');
    d.textContent = text;
    return d.innerHTML;
}
