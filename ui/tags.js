/**
 * tags.js - 标签系统
 * 
 * 功能：
 * - 从所有笔记中提取唯一标签
 * - 渲染胶囊样式标签筛选栏
 * - 点击标签筛选显示对应笔记
 * - 支持「全部」复位筛选
 */

/**
 * 从笔记数组中提取所有唯一标签
 * @param {Object[]} notes - 笔记数组
 * @returns {string[]} 去重后的标签数组
 */
function getAllTags(notes) {
  const tagSet = new Set();
  notes.forEach(note => {
    (note.tags || []).forEach(tag => tagSet.add(tag));
  });
  return [...tagSet];
}

/**
 * 渲染标签筛选栏
 * @param {HTMLElement} container - 标签筛选容器元素
 * @param {Object[]} notes - 所有笔记（用于提取标签）
 * @param {Function} onFilter - 筛选回调 (tag: string|null) => void，null表示显示全部
 */
function renderTagFilter(container, notes, onFilter) {
  if (!container) return;

  const tags = getAllTags(notes);

  // 无标签时隐藏
  if (tags.length === 0) {
    container.innerHTML = '';
    container.style.display = 'none';
    return;
  }

  container.style.display = 'flex';

  // 渲染标签胶囊
  container.innerHTML = `
    <span class="tag-pill active" data-tag="">全部</span>
    ${tags.map(tag => `<span class="tag-pill" data-tag="${escapeHTML(tag)}">#${escapeHTML(tag)}</span>`).join('')}
  `;

  // 绑定点击事件
  container.querySelectorAll('.tag-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      // 切换激活状态
      container.querySelectorAll('.tag-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');

      // 触发筛选回调
      const selectedTag = pill.dataset.tag || null;
      if (typeof onFilter === 'function') {
        onFilter(selectedTag);
      }
    });
  });
}

/**
 * 按标签筛选笔记
 * @param {Object[]} notes - 笔记数组
 * @param {string|null} tag - 标签名，null返回全部
 * @returns {Object[]} 筛选后的笔记数组
 */
function filterNotesByTag(notes, tag) {
  if (!tag) return notes;
  return notes.filter(note => (note.tags || []).includes(tag));
}
