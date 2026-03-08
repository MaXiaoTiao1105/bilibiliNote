/**
 * screenshot.js - 视频截图模块（内容脚本）
 * 
 * 负责捕获B站视频当前帧画面。
 * 使用 JPEG 格式（质量 0.7）以减少存储体积。
 */

// 内容脚本命名空间（使用 var 允许多文件重复声明）
var BiliNote = window.BiliNote || {};
window.BiliNote = BiliNote;

// ========== 工具函数（供其他内容脚本模块使用） ==========

/**
 * 格式化时间戳（秒 → MM:SS 或 HH:MM:SS）
 * @param {number} seconds - 秒数
 * @returns {string} 格式化时间
 */
BiliNote.formatTimestamp = function(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const pad = n => n.toString().padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

/**
 * 从B站URL中提取视频ID
 * @param {string} url - 页面URL
 * @returns {string|null} 视频ID
 */
BiliNote.getVideoId = function(url) {
  if (!url) return null;
  const match = url.match(/\/video\/(BV[\w]+|av\d+)/);
  if (!match) return null;
  try {
    const params = new URLSearchParams(new URL(url).search);
    const page = params.get('p');
    return page && page !== '1' ? `${match[1]}_p${page}` : match[1];
  } catch (e) {
    return match[1];
  }
};

// ========== 截图功能 ==========

/**
 * 捕获当前视频帧截图
 * 使用 canvas 绘制视频帧，输出为 JPEG base64（质量 0.7）
 * 最大宽度限制为 960px 以控制体积
 * 
 * @returns {Promise<string|null>} JPEG base64 数据（不含 data URI 前缀），失败返回 null
 */
BiliNote.captureScreenshot = async function() {
  const videoPlayer = BiliNote.videoPlayer;
  if (!videoPlayer) {
    console.warn('[B站笔记] 截图失败：未找到视频播放器');
    return null;
  }

  try {
    const canvas = document.createElement('canvas');
    const maxW = 960;
    const srcW = videoPlayer.videoWidth || 640;
    const srcH = videoPlayer.videoHeight || 360;
    const scale = srcW > maxW ? maxW / srcW : 1;

    canvas.width = Math.round(srcW * scale);
    canvas.height = Math.round(srcH * scale);

    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoPlayer, 0, 0, canvas.width, canvas.height);

    // 使用 JPEG 格式，质量 0.7，比 PNG 体积小 5~10 倍
    const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    const base64Data = dataUrl.split(',')[1].replace(/\s/g, '');

    console.log('[B站笔记] 截图成功');
    return base64Data;
  } catch (error) {
    console.error('[B站笔记] 截图失败:', error);
    return null;
  }
};
