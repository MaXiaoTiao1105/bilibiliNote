// 内容脚本 - 注入到B站页面

// 全局变量
let noteInput = null;
let screenshotCanvas = null;
let videoPlayer = null;
let videoTitle = '';
let videoUrl = '';

// 插件加载状态标记
window.BILIBILI_NOTE_PLUGIN_LOADED = 'initializing';

// 初始化
init();

function init() {
  // 验证当前页面是否为B站页面
  if (!isBilibiliPage()) {
    console.warn('B站笔记插件：当前页面不是B站页面，插件功能受限');
    window.BILIBILI_NOTE_PLUGIN_LOADED = false;
    return;
  }
  
  console.log('B站笔记插件已加载，当前页面:', window.location.href);
  
  // 标记插件已成功加载
  window.BILIBILI_NOTE_PLUGIN_LOADED = true;

  // 监听来自background script的消息
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('收到消息:', message.action);
    if (message.action === 'openNoteInput') {
      openNoteInput();
      return true;
    }
    return false;
  });

  // 监听视频加载
  observeVideoPlayer();
  
  // 获取当前视频信息
  updateVideoInfo();
}

// 检查当前页面是否为B站页面
function isBilibiliPage() {
  const url = window.location.href;
  const hostname = window.location.hostname;
  return hostname.includes('bilibili.com') || url.includes('bilibili.com');
}

// 观察视频播放器变化
function observeVideoPlayer() {
  const observer = new MutationObserver(() => {
    const player = document.querySelector('video');
    if (player && player !== videoPlayer) {
      videoPlayer = player;
      console.log('视频播放器已找到');
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
}

// 更新视频信息
function updateVideoInfo() {
  // 获取视频标题
  const titleElement = document.querySelector('.video-title, h1[title]');
  videoTitle = titleElement ? titleElement.textContent.trim() : document.title;
  
  // 获取视频URL
  videoUrl = window.location.href;
  
  console.log('视频信息更新:', { videoTitle, videoUrl });
}

// 打开笔记输入框
function openNoteInput() {
  if (noteInput) {
    noteInput.remove();
    noteInput = null;
  }
  
  // 获取当前时间戳
  const timestamp = getCurrentTimestamp();
  
  // 创建输入框容器
  noteInput = document.createElement('div');
  noteInput.id = 'bilibili-note-input';
  noteInput.innerHTML = `
    <div class="note-input-container">
      <div class="note-input-header">
        <span>记录笔记</span>
        <button class="close-btn">&times;</button>
      </div>
      <div class="note-input-body">
        <div class="timestamp-display">
          时间戳: <span class="timestamp-value">${formatTimestamp(timestamp)}</span>
          <button class="capture-btn">截图</button>
        </div>
        <textarea class="note-textarea" placeholder="输入笔记内容..."></textarea>
        <div class="note-hint">按 Enter 保存，Shift + Enter 换行</div>
        <div class="screenshot-preview"></div>
      </div>
      <div class="note-input-footer">
        <button class="cancel-btn">取消</button>
        <button class="save-btn">保存</button>
      </div>
    </div>
  `;
  
  document.body.appendChild(noteInput);
  
  // 添加事件监听
  const closeBtn = noteInput.querySelector('.close-btn');
  const cancelBtn = noteInput.querySelector('.cancel-btn');
  const saveBtn = noteInput.querySelector('.save-btn');
  const captureBtn = noteInput.querySelector('.capture-btn');
  const textarea = noteInput.querySelector('.note-textarea');
  
  closeBtn.addEventListener('click', () => closeNoteInput());
  cancelBtn.addEventListener('click', () => closeNoteInput());
  saveBtn.addEventListener('click', () => saveNote());
  captureBtn.addEventListener('click', () => captureScreenshot());
  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      saveNote();
    }
    // Shift+Enter 允许换行（默认行为）
  });
  
  // 自动聚焦到文本区域
  textarea.focus();
  
  // 监听ESC键关闭
  document.addEventListener('keydown', handleEscapeKey);
}

// 关闭笔记输入框
function closeNoteInput() {
  if (noteInput) {
    noteInput.remove();
    noteInput = null;
    document.removeEventListener('keydown', handleEscapeKey);
  }
}

// 处理ESC键
function handleEscapeKey(e) {
  if (e.key === 'Escape') {
    closeNoteInput();
  }
}

// 获取当前时间戳（秒）
function getCurrentTimestamp() {
  if (videoPlayer && !isNaN(videoPlayer.currentTime)) {
    return Math.floor(videoPlayer.currentTime);
  }
  return 0;
}

// 格式化时间戳
function formatTimestamp(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  
  if (hours > 0) {
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  } else {
    return `${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
}

// 捕获截图
async function captureScreenshot() {
  if (!videoPlayer) {
    alert('未找到视频播放器');
    return;
  }
  
  try {
    // 创建canvas，限制最大宽度以减小体积
    const canvas = document.createElement('canvas');
    const maxW = 960;
    const srcW = videoPlayer.videoWidth || 640;
    const srcH = videoPlayer.videoHeight || 360;
    const scale = srcW > maxW ? maxW / srcW : 1;
    canvas.width = Math.round(srcW * scale);
    canvas.height = Math.round(srcH * scale);
    const ctx = canvas.getContext('2d');
    
    // 绘制视频帧到canvas
    ctx.drawImage(videoPlayer, 0, 0, canvas.width, canvas.height);
    
    // 使用 JPEG 压缩（质量 0.8），比 PNG 体积小 5~10 倍
    const screenshotData = canvas.toDataURL('image/jpeg', 0.8).split(',')[1].replace(/\s/g, '');
    
    // 显示预览
    const preview = noteInput.querySelector('.screenshot-preview');
    preview.innerHTML = `
      <div class="screenshot-item">
        <img src="data:image/jpeg;base64,${screenshotData}" alt="截图预览">
        <button class="remove-screenshot-btn">移除</button>
      </div>
    `;
    
    // 存储截图数据
    screenshotCanvas = screenshotData;
    
    // 添加移除按钮事件
    const removeBtn = preview.querySelector('.remove-screenshot-btn');
    removeBtn.addEventListener('click', () => {
      preview.innerHTML = '';
      screenshotCanvas = null;
    });
    
    console.log('截图已捕获');
  } catch (error) {
    console.error('截图失败:', error);
    alert('截图失败，请重试');
  }
}

// 保存笔记
async function saveNote() {
  const textarea = noteInput.querySelector('.note-textarea');
  const content = textarea.value.trim();
  
  if (!content) {
    alert('请输入笔记内容');
    return;
  }
  
  const timestamp = getCurrentTimestamp();
  
  const note = {
    timestamp,
    content,
    screenshot: screenshotCanvas,
    videoTitle,
    videoUrl,
    createdAt: Date.now()
  };
  
  try {
    // 发送消息给background script保存笔记
    chrome.runtime.sendMessage({ action: 'saveNote', note }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('保存失败:', chrome.runtime.lastError);
        alert('保存失败，请重试');
        return;
      }
      
      if (response && response.success) {
        console.log('笔记保存成功');
        closeNoteInput();
        showNotification('笔记已保存');
      } else {
        console.error('保存失败:', response?.error);
        alert('保存失败，请重试');
      }
    });
  } catch (error) {
    console.error('保存笔记失败:', error);
    alert('保存失败，请重试');
  }
}

// 显示通知
function showNotification(message) {
  const notification = document.createElement('div');
  notification.className = 'bilibili-note-notification';
  notification.textContent = message;
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: #4CAF50;
    color: white;
    padding: 12px 24px;
    border-radius: 4px;
    z-index: 10000;
    box-shadow: 0 2px 10px rgba(0,0,0,0.2);
    animation: fadeInOut 3s ease-in-out;
  `;
  
  document.body.appendChild(notification);
  
  // 添加动画样式
  if (!document.querySelector('#note-notification-style')) {
    const style = document.createElement('style');
    style.id = 'note-notification-style';
    style.textContent = `
      @keyframes fadeInOut {
        0% { opacity: 0; transform: translateY(-10px); }
        10% { opacity: 1; transform: translateY(0); }
        90% { opacity: 1; transform: translateY(0); }
        100% { opacity: 0; transform: translateY(-10px); }
      }
    `;
    document.head.appendChild(style);
  }
  
  setTimeout(() => {
    if (notification.parentNode) {
      notification.parentNode.removeChild(notification);
    }
  }, 3000);
}

// 跳转到指定时间戳
function jumpToTimestamp(timestamp) {
  if (videoPlayer) {
    videoPlayer.currentTime = timestamp;
    videoPlayer.play();
  } else {
    // 尝试寻找视频播放器
    const player = document.querySelector('video');
    if (player) {
      player.currentTime = timestamp;
      player.play();
    }
  }
}

// 监听来自popup的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'jumpToTimestamp') {
    jumpToTimestamp(message.timestamp);
    sendResponse({ success: true });
  } else if (message.action === 'getVideoInfo') {
    updateVideoInfo();
    sendResponse({ videoTitle, videoUrl });
  }
  return true;
});