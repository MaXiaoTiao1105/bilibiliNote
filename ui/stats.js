/**
 * stats.js - 学习统计面板
 * 
 * 在侧边栏顶部显示学习统计信息：
 * - 笔记数量
 * - 截图数量
 * - 学习时间区间
 */

/**
 * 渲染学习统计面板
 * @param {HTMLElement} container - 统计面板容器元素
 * @param {Object[]} notes - 笔记数组
 */
function renderStats(container, notes) {
  if (!container) return;

  const noteCount = notes.length;
  const screenshotCount = notes.filter(n => n.screenshot).length;

  // 计算学习时间区间
  let timeRange = '--';
  if (notes.length > 0) {
    const sorted = [...notes].sort((a, b) => a.timestamp - b.timestamp);
    const minTime = formatTimestamp(sorted[0].timestamp);
    const maxTime = formatTimestamp(sorted[sorted.length - 1].timestamp);
    timeRange = `${minTime} - ${maxTime}`;
  }

  container.innerHTML = `
    <div class="stat-item">
      <span class="stat-icon">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
      </span>
      <span class="stat-label">笔记</span>
      <span class="stat-value">${noteCount}</span>
    </div>
    <div class="stat-item">
      <span class="stat-icon">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
      </span>
      <span class="stat-label">截图</span>
      <span class="stat-value">${screenshotCount}</span>
    </div>
    <div class="stat-item">
      <span class="stat-icon">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
      </span>
      <span class="stat-label">区间</span>
      <span class="stat-value">${timeRange}</span>
    </div>
  `;
}
