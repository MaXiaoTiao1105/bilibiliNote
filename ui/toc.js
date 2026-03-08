/**
 * toc.js - 笔记目录（Table of Contents）
 * 
 * 自动根据笔记生成视频目录：
 * - 按时间戳排序
 * - 标题取笔记内容前20个字（去除标签后）
 * - 点击目录项跳转到对应时间
 * - 目录固定在侧边栏顶部（sticky），支持折叠
 */

/**
 * 渲染笔记目录
 * @param {HTMLElement} container - 目录容器元素
 * @param {Object[]} notes - 笔记数组
 * @param {Function} onJump - 跳转回调 (timestamp) => void
 */
function renderTOC(container, notes, onJump) {
  if (!container) return;

  // 无笔记时隐藏目录
  if (notes.length === 0) {
    container.innerHTML = '';
    container.style.display = 'none';
    return;
  }

  container.style.display = 'block';

  // 按时间戳排序
  const sorted = [...notes].sort((a, b) => a.timestamp - b.timestamp);

  // 生成目录项
  const items = sorted.map(note => {
    // 标题为笔记内容前20个字（去除 #标签 后）
    const cleanContent = note.content.replace(/#[^\s#]+/g, '').trim();
    const title = cleanContent.substring(0, 20) || '无标题';
    const time = note.formattedTime || formatTimestamp(note.timestamp);

    return `
      <div class="toc-item" data-timestamp="${note.timestamp}" title="${escapeHTML(cleanContent)}">
        <span class="toc-time">${time}</span>
        <span class="toc-title">${escapeHTML(title)}</span>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div class="toc-header" id="tocToggle">
      <span class="toc-header-text">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
        笔记目录
      </span>
      <span class="toc-arrow">▼</span>
    </div>
    <div class="toc-list" id="tocList">${items}</div>
  `;

  // 折叠/展开目录
  container.querySelector('#tocToggle').addEventListener('click', () => {
    const list = container.querySelector('#tocList');
    const arrow = container.querySelector('.toc-arrow');
    list.classList.toggle('collapsed');
    arrow.textContent = list.classList.contains('collapsed') ? '▶' : '▼';
  });

  // 点击目录项跳转
  container.querySelectorAll('.toc-item').forEach(item => {
    item.addEventListener('click', () => {
      const ts = parseFloat(item.dataset.timestamp);
      if (typeof onJump === 'function') {
        onJump(ts);
      }
    });
  });
}
