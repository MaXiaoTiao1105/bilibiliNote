/**
 * noteUI.js - 笔记输入界面模块（内容脚本）
 * 
 * 负责创建和管理笔记输入弹窗。
 * 支持：
 * - 显示当前时间戳
 * - 文本输入（支持 #标签）
 * - 视频截图预览
 * - 保存笔记到后台
 */

// 确保命名空间存在（使用 var 允许多文件重复声明）
var BiliNote = window.BiliNote || {};
window.BiliNote = BiliNote;

// 模块内部状态
BiliNote._noteInput = null;        // 当前输入框DOM元素
BiliNote._screenshotData = null;   // 当前截图base64数据
BiliNote._wasPlaying = false;      // 打开笔记前视频是否在播放（用于自动恢复）

/**
 * 打开笔记输入框
 * 在页面右上角弹出笔记输入对话框
 */
BiliNote.openNoteInput = function() {
  // 如果已打开，先关闭
  if (BiliNote._noteInput) {
    BiliNote.closeNoteInput();
  }

  // 获取当前视频时间戳
  const timestamp = BiliNote.getCurrentTimestamp();
  const formattedTime = BiliNote.formatTimestamp(timestamp);

  // 创建输入框容器
  const noteInput = document.createElement('div');
  noteInput.id = 'bilibili-note-input';
  noteInput.innerHTML = `
    <div class="note-input-container">
      <div class="note-input-header">
        <span>记录笔记</span>
        <button class="close-btn">&times;</button>
      </div>
      <div class="note-input-body">
        <div class="timestamp-display">
          时间戳: <span class="timestamp-value">${formattedTime}</span>
          <button class="capture-btn">截图</button>
        </div>
        <textarea class="note-textarea" placeholder="输入笔记内容... 使用 #标签 添加标签"></textarea>
        <div class="note-hint">
          <span>Enter 保存 · Shift+Enter 换行 · 支持 #标签</span>
        </div>
        <div class="screenshot-preview"></div>
      </div>
      <div class="note-input-footer">
        <button class="cancel-btn">取消</button>
        <button class="save-btn">保存</button>
      </div>
    </div>
  `;

  document.body.appendChild(noteInput);
  BiliNote._noteInput = noteInput;
  BiliNote._screenshotData = null;

  // 自动暂停视频
  if (BiliNote.videoPlayer && !BiliNote.videoPlayer.paused) {
    BiliNote._wasPlaying = true;
    BiliNote.videoPlayer.pause();
  } else {
    BiliNote._wasPlaying = false;
  }

  // 绑定事件
  const closeBtn = noteInput.querySelector('.close-btn');
  const cancelBtn = noteInput.querySelector('.cancel-btn');
  const saveBtn = noteInput.querySelector('.save-btn');
  const captureBtn = noteInput.querySelector('.capture-btn');
  const textarea = noteInput.querySelector('.note-textarea');

  closeBtn.addEventListener('click', () => BiliNote.closeNoteInput());
  cancelBtn.addEventListener('click', () => BiliNote.closeNoteInput());
  saveBtn.addEventListener('click', () => BiliNote._handleSaveNote());
  captureBtn.addEventListener('click', () => BiliNote._handleCapture());

  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      BiliNote._handleSaveNote();
    }
  });

  // 自动聚焦
  textarea.focus();

  // ESC关闭
  document.addEventListener('keydown', BiliNote._handleEscapeKey);
};

/**
 * 关闭笔记输入框
 */
BiliNote.closeNoteInput = function() {
  if (BiliNote._noteInput) {
    BiliNote._noteInput.remove();
    BiliNote._noteInput = null;
    BiliNote._screenshotData = null;
    document.removeEventListener('keydown', BiliNote._handleEscapeKey);

    // 自动恢复视频播放
    if (BiliNote._wasPlaying && BiliNote.videoPlayer) {
      BiliNote.videoPlayer.play();
      BiliNote._wasPlaying = false;
    }
  }
};

/**
 * ESC键关闭处理
 * @param {KeyboardEvent} e
 */
BiliNote._handleEscapeKey = function(e) {
  if (e.key === 'Escape') {
    BiliNote.closeNoteInput();
  }
};

/**
 * 处理截图按钮点击
 */
BiliNote._handleCapture = async function() {
  const screenshotData = await BiliNote.captureScreenshot();
  if (!screenshotData) {
    alert('截图失败，请确保视频正在播放');
    return;
  }

  BiliNote._screenshotData = screenshotData;

  // 显示预览
  const preview = BiliNote._noteInput.querySelector('.screenshot-preview');
  preview.innerHTML = `
    <div class="screenshot-item">
      <img src="data:image/jpeg;base64,${screenshotData}" alt="截图预览">
      <button class="remove-screenshot-btn">移除截图</button>
    </div>
  `;

  // 移除按钮事件
  preview.querySelector('.remove-screenshot-btn').addEventListener('click', () => {
    preview.innerHTML = '';
    BiliNote._screenshotData = null;
  });
};

/**
 * 处理保存笔记
 * 收集输入内容，发送到后台保存
 */
BiliNote._handleSaveNote = function() {
  const textarea = BiliNote._noteInput.querySelector('.note-textarea');
  const content = textarea.value.trim();

  if (!content) {
    alert('请输入笔记内容');
    return;
  }

  const timestamp = BiliNote.getCurrentTimestamp();

  // 构建笔记对象
  const note = {
    videoId: BiliNote.videoId || BiliNote.getVideoId(BiliNote.videoUrl) || 'unknown',
    videoTitle: BiliNote.videoTitle,
    videoUrl: BiliNote.videoUrl,
    timestamp,
    formattedTime: BiliNote.formatTimestamp(timestamp),
    content,
    screenshot: BiliNote._screenshotData,
    createdAt: Date.now()
  };

  // 发送到后台保存
  try {
    chrome.runtime.sendMessage({ action: 'saveNote', note }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('[B站笔记] 保存失败:', chrome.runtime.lastError);
        alert('保存失败，请重试');
        return;
      }

      if (response && response.success) {
        console.log('[B站笔记] 笔记保存成功');
        BiliNote.closeNoteInput();
        BiliNote.showNotification('笔记已保存');
      } else {
        console.error('[B站笔记] 保存失败:', response?.error);
        alert('保存失败，请重试');
      }
    });
  } catch (error) {
    console.error('[B站笔记] 保存笔记异常:', error);
    alert('保存失败，请重试');
  }
};

/**
 * 获取当前视频播放时间（秒）
 * @returns {number} 当前时间戳（秒）
 */
BiliNote.getCurrentTimestamp = function() {
  if (BiliNote.videoPlayer && !isNaN(BiliNote.videoPlayer.currentTime)) {
    return Math.floor(BiliNote.videoPlayer.currentTime);
  }
  return 0;
};
