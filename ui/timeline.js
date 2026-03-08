/**
 * timeline.js - 时间轴视图
 * 
 * 支持：内联编辑、时间戳跳转、标签高亮、截图、删除
 */

/**
 * 渲染时间轴视图
 * @param {HTMLElement} container
 * @param {Object[]} notes
 * @param {Function} onJump - (timestamp) => void
 * @param {Function} onDelete - (videoId, noteId) => void
 * @param {Function} [onEdit] - (videoId, noteId, newContent) => void
 */
function renderTimeline(container, notes, onJump, onDelete, onEdit) {
  if (!container) return;

  if (notes.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="#ccc" stroke-width="1.5"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
        <p>暂无笔记</p>
        <p class="hint">在B站视频页面按 <kbd>Alt+N</kbd> 开始记录</p>
      </div>`;
    return;
  }

  const sorted = [...notes].sort((a, b) => a.timestamp - b.timestamp);

  container.innerHTML = `<div class="timeline-line"></div>` + sorted.map(note => {
    const time = note.formattedTime || formatTimestamp(note.timestamp);
    const date = new Date(note.createdAt).toLocaleString('zh-CN', {
      month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    });
    const tagsHtml = (note.tags || []).map(tag =>
      `<span class="note-tag">#${escapeHTML(tag)}</span>`
    ).join('');
    let screenshotHtml = '';
    if (note.screenshot) {
      const clean = note.screenshot.replace(/\s/g, '');
      screenshotHtml = `<div class="timeline-screenshot"><img src="data:image/jpeg;base64,${clean}" alt="截图" loading="lazy"></div>`;
    }
    const displayContent = escapeHTML(note.content).replace(/#([^\s#]+)/g, '<span class="content-tag">#$1</span>');

    return `
      <div class="timeline-item" data-note-id="${note.id}" data-video-id="${note.videoId}">
        <div class="timeline-dot"></div>
        <div class="timeline-card">
          <div class="timeline-card-header">
            <button class="ts-badge" data-timestamp="${note.timestamp}" title="跳转到 ${time}">${time}</button>
            <span class="note-date">${date}</span>
            <button class="note-edit-btn" data-note-id="${note.id}" data-video-id="${note.videoId}" title="编辑">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="note-del" data-note-id="${note.id}" data-video-id="${note.videoId}" title="删除">&times;</button>
          </div>
          <div class="timeline-card-body">
            <div class="timeline-text" data-raw="${escapeAttr(note.content)}">${displayContent}</div>
            ${tagsHtml ? `<div class="timeline-tags">${tagsHtml}</div>` : ''}
            ${screenshotHtml}
          </div>
        </div>
      </div>`;
  }).join('');

  // 绑定跳转
  container.querySelectorAll('.ts-badge').forEach(btn => {
    btn.addEventListener('click', () => onJump(parseFloat(btn.dataset.timestamp)));
  });

  // 绑定删除
  container.querySelectorAll('.note-del').forEach(btn => {
    btn.addEventListener('click', () => onDelete(btn.dataset.videoId, btn.dataset.noteId));
  });

  // 绑定编辑
  container.querySelectorAll('.note-edit-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.timeline-item');
      const textEl = item.querySelector('.timeline-text');
      const rawContent = textEl.getAttribute('data-raw');
      _enterEditMode(item, textEl, rawContent, onEdit);
    });
  });
}

/**
 * 进入内联编辑模式
 */
function _enterEditMode(item, textEl, rawContent, onEdit) {
  if (item.classList.contains('editing')) return;
  item.classList.add('editing');

  const videoId = item.dataset.videoId;
  const noteId = item.dataset.noteId;

  // 替换文本为 textarea
  const textarea = document.createElement('textarea');
  textarea.className = 'inline-edit-textarea';
  textarea.value = rawContent;
  textarea.rows = Math.max(2, rawContent.split('\n').length);

  const btnBar = document.createElement('div');
  btnBar.className = 'inline-edit-btns';
  btnBar.innerHTML = `<button class="inline-save-btn">保存</button><button class="inline-cancel-btn">取消</button>`;

  textEl.style.display = 'none';
  textEl.parentNode.insertBefore(textarea, textEl);
  textEl.parentNode.insertBefore(btnBar, textEl);
  textarea.focus();

  const exitEdit = () => {
    textarea.remove();
    btnBar.remove();
    textEl.style.display = '';
    item.classList.remove('editing');
  };

  btnBar.querySelector('.inline-cancel-btn').addEventListener('click', exitEdit);
  btnBar.querySelector('.inline-save-btn').addEventListener('click', () => {
    const newContent = textarea.value.trim();
    if (!newContent) return;
    if (typeof onEdit === 'function') {
      onEdit(videoId, noteId, newContent);
    }
    exitEdit();
  });

  // Ctrl+Enter 保存
  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault();
      btnBar.querySelector('.inline-save-btn').click();
    }
    if (e.key === 'Escape') exitEdit();
  });
}
