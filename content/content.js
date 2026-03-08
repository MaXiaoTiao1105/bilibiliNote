/**
 * content.js - 内容脚本主模块
 * 
 * 负责：
 * - 初始化插件（检测B站页面、查找视频播放器）
 * - 监听来自后台和弹窗的消息
 * - 视频播放器观察与信息更新
 * - 时间戳跳转、前后笔记跳转
 * - 视频进度条笔记标记
 * - 页面通知
 */

var BiliNote = window.BiliNote || {};
window.BiliNote = BiliNote;

// ========== 全局状态 ==========

BiliNote.videoPlayer = null;
BiliNote.videoTitle = '';
BiliNote.videoUrl = '';
BiliNote.videoId = '';
BiliNote._noteTimestamps = [];  // 当前视频的笔记时间戳列表（用于进度条标记和跳转）

window.BILIBILI_NOTE_PLUGIN_LOADED = 'initializing';

// ========== 初始化 ==========

BiliNote.init = function() {
  if (!BiliNote._isBilibiliPage()) {
    window.BILIBILI_NOTE_PLUGIN_LOADED = false;
    return;
  }

  console.log('[B站笔记] 插件已加载');
  window.BILIBILI_NOTE_PLUGIN_LOADED = true;

  // 统一消息监听
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message.action) {
      case 'openNoteInput':
        BiliNote.openNoteInput();
        sendResponse({ success: true });
        return true;

      case 'jumpToTimestamp':
        BiliNote.jumpToTimestamp(message.timestamp);
        sendResponse({ success: true });
        return true;

      case 'getVideoInfo':
        BiliNote.updateVideoInfo();
        sendResponse({
          videoTitle: BiliNote.videoTitle,
          videoUrl: BiliNote.videoUrl,
          videoId: BiliNote.videoId
        });
        return true;

      case 'quickScreenshot':
        BiliNote._handleQuickScreenshot();
        sendResponse({ success: true });
        return true;

      case 'jumpPrevNote':
        BiliNote._jumpToAdjacentNote(-1);
        sendResponse({ success: true });
        return true;

      case 'jumpNextNote':
        BiliNote._jumpToAdjacentNote(1);
        sendResponse({ success: true });
        return true;

      case 'updateNoteMarkers':
        // 从 popup/sidepanel 接收笔记时间戳列表，更新进度条标记
        BiliNote._noteTimestamps = message.timestamps || [];
        BiliNote._renderProgressMarkers();
        sendResponse({ success: true });
        return true;

      default:
        return false;
    }
  });

  BiliNote._observeVideoPlayer();
  BiliNote.updateVideoInfo();
  // 延迟加载进度条标记（等待播放器就绪）
  setTimeout(() => BiliNote._loadAndRenderMarkers(), 2000);
};

// ========== 页面检测 ==========

BiliNote._isBilibiliPage = function() {
  return window.location.hostname.includes('bilibili.com');
};

// ========== 视频播放器管理 ==========

BiliNote._observeVideoPlayer = function() {
  const observer = new MutationObserver(() => {
    const player = document.querySelector('video');
    if (player && player !== BiliNote.videoPlayer) {
      BiliNote.videoPlayer = player;
      // 视频切换时重新加载标记
      setTimeout(() => BiliNote._loadAndRenderMarkers(), 500);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  const player = document.querySelector('video');
  if (player) BiliNote.videoPlayer = player;
};

BiliNote.updateVideoInfo = function() {
  const titleElement = document.querySelector('.video-title, h1[title]');
  BiliNote.videoTitle = titleElement ? titleElement.textContent.trim() : document.title;
  BiliNote.videoUrl = window.location.href;
  BiliNote.videoId = BiliNote.getVideoId(BiliNote.videoUrl) || '';
};

// ========== 时间戳跳转 ==========

BiliNote.jumpToTimestamp = function(timestamp) {
  const player = BiliNote.videoPlayer || document.querySelector('video');
  if (player) {
    player.currentTime = timestamp;
    player.play();
  }
};

/**
 * 跳转到相邻笔记（上一条/下一条）
 * @param {number} direction - -1 上一条, 1 下一条
 */
BiliNote._jumpToAdjacentNote = function(direction) {
  if (!BiliNote._noteTimestamps.length || !BiliNote.videoPlayer) return;

  const currentTime = BiliNote.videoPlayer.currentTime;
  const sorted = [...BiliNote._noteTimestamps].sort((a, b) => a - b);

  let target = null;
  if (direction < 0) {
    // 找当前时间之前的最近笔记
    for (let i = sorted.length - 1; i >= 0; i--) {
      if (sorted[i] < currentTime - 1) { target = sorted[i]; break; }
    }
  } else {
    // 找当前时间之后的最近笔记
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i] > currentTime + 1) { target = sorted[i]; break; }
    }
  }

  if (target !== null) {
    BiliNote.jumpToTimestamp(target);
    BiliNote.showNotification(`跳转到 ${BiliNote.formatTimestamp(target)}`);
  }
};

// ========== 快速截图 ==========

BiliNote._handleQuickScreenshot = async function() {
  const screenshotData = await BiliNote.captureScreenshot();
  if (!screenshotData) {
    BiliNote.showNotification('截图失败');
    return;
  }

  const timestamp = BiliNote.getCurrentTimestamp();
  const note = {
    videoId: BiliNote.videoId || BiliNote.getVideoId(BiliNote.videoUrl) || 'unknown',
    videoTitle: BiliNote.videoTitle,
    videoUrl: BiliNote.videoUrl,
    timestamp,
    formattedTime: BiliNote.formatTimestamp(timestamp),
    content: `截图 ${BiliNote.formatTimestamp(timestamp)}`,
    screenshot: screenshotData,
    createdAt: Date.now()
  };

  chrome.runtime.sendMessage({ action: 'saveNote', note }, (response) => {
    if (response && response.success) {
      BiliNote.showNotification('截图已保存');
    }
  });
};

// ========== 视频进度条笔记标记 ==========

/**
 * 从 storage 加载当前视频的笔记时间戳，渲染到进度条
 */
BiliNote._loadAndRenderMarkers = async function() {
  if (!BiliNote.videoId) return;
  try {
    // 直接读取 storage（content script 可以访问 chrome.storage）
    const key = `video_${BiliNote.videoId}`;
    const result = await chrome.storage.local.get(key);
    const videoData = result[key];
    if (videoData && videoData.notes) {
      BiliNote._noteTimestamps = videoData.notes.map(n => n.timestamp);
      BiliNote._renderProgressMarkers();
    }
  } catch (e) {
    console.warn('[B站笔记] 加载进度条标记失败:', e);
  }
};

/**
 * 在B站视频进度条上渲染笔记标记点
 */
BiliNote._renderProgressMarkers = function() {
  // 移除旧标记
  document.querySelectorAll('.bili-note-marker').forEach(el => el.remove());

  if (!BiliNote._noteTimestamps.length || !BiliNote.videoPlayer) return;

  const progressBar = document.querySelector('.bpx-player-progress-wrap, .bilibili-player-video-progress');
  if (!progressBar) return;

  const duration = BiliNote.videoPlayer.duration;
  if (!duration || isNaN(duration)) return;

  // 确保进度条有 position: relative
  if (getComputedStyle(progressBar).position === 'static') {
    progressBar.style.position = 'relative';
  }

  BiliNote._noteTimestamps.forEach(ts => {
    if (ts > duration) return;
    const pct = (ts / duration) * 100;

    const marker = document.createElement('div');
    marker.className = 'bili-note-marker';
    marker.title = `笔记 ${BiliNote.formatTimestamp(ts)}`;
    marker.style.cssText = `
      position: absolute;
      left: ${pct}%;
      top: -3px;
      width: 6px;
      height: 6px;
      background: #fb7299;
      border-radius: 50%;
      z-index: 30;
      pointer-events: auto;
      cursor: pointer;
      transform: translateX(-50%);
      box-shadow: 0 0 3px rgba(251,114,153,0.6);
      transition: transform 0.15s;
    `;
    marker.addEventListener('mouseenter', () => { marker.style.transform = 'translateX(-50%) scale(1.8)'; });
    marker.addEventListener('mouseleave', () => { marker.style.transform = 'translateX(-50%)'; });
    marker.addEventListener('click', (e) => {
      e.stopPropagation();
      BiliNote.jumpToTimestamp(ts);
    });

    progressBar.appendChild(marker);
  });
};

// ========== 页面通知 ==========

BiliNote.showNotification = function(message) {
  const notification = document.createElement('div');
  notification.className = 'bilibili-note-notification';
  notification.textContent = message;
  notification.style.cssText = `
    position: fixed; top: 20px; right: 20px; background: #4CAF50; color: white;
    padding: 12px 24px; border-radius: 4px; z-index: 10000;
    box-shadow: 0 2px 10px rgba(0,0,0,0.2); animation: noteToastFade 3s ease-in-out;
  `;
  document.body.appendChild(notification);

  if (!document.querySelector('#note-notification-style')) {
    const style = document.createElement('style');
    style.id = 'note-notification-style';
    style.textContent = `
      @keyframes noteToastFade {
        0% { opacity: 0; transform: translateY(-10px); }
        10% { opacity: 1; transform: translateY(0); }
        90% { opacity: 1; transform: translateY(0); }
        100% { opacity: 0; transform: translateY(-10px); }
      }
    `;
    document.head.appendChild(style);
  }

  setTimeout(() => { if (notification.parentNode) notification.parentNode.removeChild(notification); }, 3000);
};

// ========== 启动 ==========

BiliNote.init();
