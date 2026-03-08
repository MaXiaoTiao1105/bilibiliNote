/**
 * search.js - 全文搜索模块
 * 
 * 搜索笔记的 content、videoTitle、tags 字段，
 * 命中关键词高亮显示，点击可跳转。
 */

/**
 * 渲染搜索栏
 * @param {HTMLElement} container - 搜索栏容器
 * @param {Function} onSearch - 搜索回调 (keyword: string) => void
 */
function renderSearchBar(container, onSearch) {
  if (!container) return;
  container.innerHTML = `
    <svg class="search-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
    <input type="text" id="searchInput" class="search-input" placeholder="搜索笔记内容、标签...">
    <button id="searchClear" class="search-clear" style="display:none">&times;</button>
  `;

  const input = container.querySelector('#searchInput');
  const clearBtn = container.querySelector('#searchClear');

  let debounceTimer = null;
  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    const keyword = input.value.trim();
    clearBtn.style.display = keyword ? 'flex' : 'none';
    debounceTimer = setTimeout(() => {
      if (typeof onSearch === 'function') onSearch(keyword);
    }, 200);
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.style.display = 'none';
    if (typeof onSearch === 'function') onSearch('');
  });
}

/**
 * 搜索笔记
 * @param {Object[]} notes - 全部笔记
 * @param {string} keyword - 搜索关键词
 * @returns {Object[]} 匹配的笔记
 */
function searchNotes(notes, keyword) {
  if (!keyword) return notes;
  const kw = keyword.toLowerCase();
  return notes.filter(note => {
    const content = (note.content || '').toLowerCase();
    const title = (note.videoTitle || '').toLowerCase();
    const tags = (note.tags || []).join(' ').toLowerCase();
    return content.includes(kw) || title.includes(kw) || tags.includes(kw);
  });
}
