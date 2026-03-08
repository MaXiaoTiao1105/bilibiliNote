/**
 * videoList.js - 视频学习列表
 * 
 * 在"全部"视图模式下按视频分组显示，
 * 每个视频显示笔记数、截图数、最新记录时间。
 */

/**
 * 渲染视频学习列表
 * @param {HTMLElement} container
 * @param {Object[]} allVideoData - getAllVideoNotes 返回值
 * @param {Function} onSelectVideo - (videoId) => void 选中视频查看详情
 */
function renderVideoList(container, allVideoData, onSelectVideo) {
  if (!container) return;

  if (!allVideoData || allVideoData.length === 0) {
    container.innerHTML = `<div class="empty-state"><p>暂无学习记录</p></div>`;
    return;
  }

  // 按最新笔记时间排序（最近的在前）
  const sorted = [...allVideoData].sort((a, b) => {
    const aMax = Math.max(...a.notes.map(n => n.createdAt || 0));
    const bMax = Math.max(...b.notes.map(n => n.createdAt || 0));
    return bMax - aMax;
  });

  container.innerHTML = sorted.map(video => {
    const noteCount = video.notes.length;
    const screenshotCount = video.notes.filter(n => n.screenshot).length;
    const latest = Math.max(...video.notes.map(n => n.createdAt || 0));
    const latestDate = new Date(latest).toLocaleString('zh-CN', {
      month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    });
    const title = video.videoTitle || video.videoId || '未知视频';
    const shortTitle = title.length > 36 ? title.substring(0, 36) + '…' : title;

    return `
      <div class="video-list-item" data-video-id="${escapeAttr(video.videoId)}">
        <div class="video-list-title" title="${escapeAttr(title)}">${escapeHTML(shortTitle)}</div>
        <div class="video-list-meta">
          <span>${noteCount} 笔记</span>
          ${screenshotCount > 0 ? `<span>${screenshotCount} 截图</span>` : ''}
          <span>${latestDate}</span>
        </div>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.video-list-item').forEach(item => {
    item.addEventListener('click', () => {
      if (typeof onSelectVideo === 'function') {
        onSelectVideo(item.dataset.videoId);
      }
    });
  });
}
