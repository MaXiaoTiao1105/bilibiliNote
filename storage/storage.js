/**
 * storage.js - 统一存储工具模块
 * 
 * 管理笔记的增删改查，提供统一数据结构。
 * 数据按 videoId 分类存储，结构如下：
 * 
 * chrome.storage.local:
 *   "videoIndex": ["BV1xxx", "BV2xxx", ...]
 *   "video_BV1xxx": {
 *     videoId, videoTitle, videoUrl,
 *     notes: [{ id, videoId, videoTitle, timestamp, formattedTime, content, screenshot, tags, createdAt }, ...]
 *   }
 */

// ========== 工具函数 ==========

/**
 * 从B站URL中提取视频ID（BV号或av号），支持分P
 * 如 BV1xxx 或 BV1xxx_p3
 * @param {string} url - B站视频页面URL
 * @returns {string|null} 视频ID
 */
function getVideoId(url) {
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
}

/**
 * 格式化时间戳（秒 → HH:MM:SS 或 MM:SS）
 * @param {number} seconds - 秒数
 * @returns {string} 格式化后的时间字符串
 */
function formatTimestamp(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const pad = n => n.toString().padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/**
 * 从笔记内容中解析标签（支持中文、英文、数字）
 * @param {string} content - 笔记内容
 * @returns {string[]} 标签数组（不含#号）
 */
function parseTags(content) {
  if (!content) return [];
  const matches = content.match(/#[^\s#]+/g);
  if (!matches) return [];
  return [...new Set(matches.map(t => t.substring(1)))];
}

/**
 * HTML转义，防止XSS
 */
function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * HTML属性值转义
 */
function escapeAttr(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ========== 存储操作 ==========

/**
 * 获取指定视频的笔记数据
 */
async function getVideoNotes(videoId) {
  if (!videoId) return null;
  const key = `video_${videoId}`;
  const result = await chrome.storage.local.get(key);
  return result[key] || null;
}

/**
 * 获取所有视频的笔记数据
 */
async function getAllVideoNotes() {
  const result = await chrome.storage.local.get('videoIndex');
  const index = result.videoIndex || [];
  if (index.length === 0) return [];
  const keys = index.map(id => `video_${id}`);
  const data = await chrome.storage.local.get(keys);
  return index.map(id => data[`video_${id}`]).filter(Boolean);
}

/**
 * 更新指定笔记的内容
 * @param {string} videoId - 视频ID
 * @param {string} noteId - 笔记ID
 * @param {Object} updates - 要更新的字段 { content?, screenshot?, ... }
 * @returns {Promise<boolean>}
 */
async function updateNoteInStorage(videoId, noteId, updates) {
  const key = `video_${videoId}`;
  const result = await chrome.storage.local.get(key);
  const videoData = result[key];
  if (!videoData) return false;

  const noteIndex = videoData.notes.findIndex(n => n.id === noteId);
  if (noteIndex === -1) return false;

  const note = videoData.notes[noteIndex];
  // 合并更新
  if (updates.content !== undefined) {
    note.content = updates.content;
    note.tags = parseTags(updates.content);
  }
  if (updates.screenshot !== undefined) note.screenshot = updates.screenshot;
  if (updates.timestamp !== undefined) {
    note.timestamp = updates.timestamp;
    note.formattedTime = formatTimestamp(updates.timestamp);
  }

  videoData.notes[noteIndex] = note;
  await chrome.storage.local.set({ [key]: videoData });
  return true;
}

/**
 * 删除指定笔记
 */
async function deleteNoteFromStorage(videoId, noteId) {
  const key = `video_${videoId}`;
  const result = await chrome.storage.local.get(key);
  const videoData = result[key];
  if (!videoData) return false;

  const initialLength = videoData.notes.length;
  videoData.notes = videoData.notes.filter(n => n.id !== noteId);
  if (videoData.notes.length === initialLength) return false;

  if (videoData.notes.length === 0) {
    await chrome.storage.local.remove(key);
    const indexResult = await chrome.storage.local.get('videoIndex');
    const videoIndex = (indexResult.videoIndex || []).filter(id => id !== videoId);
    await chrome.storage.local.set({ videoIndex });
  } else {
    await chrome.storage.local.set({ [key]: videoData });
  }
  return true;
}

/**
 * 清空所有笔记数据
 */
async function clearAllNotesFromStorage() {
  const result = await chrome.storage.local.get('videoIndex');
  const index = result.videoIndex || [];
  const keysToRemove = index.map(id => `video_${id}`);
  keysToRemove.push('videoIndex');
  keysToRemove.push('notes');
  await chrome.storage.local.remove(keysToRemove);
}

/**
 * 导出全部数据为 JSON 对象（用于备份）
 */
async function exportAllDataAsJSON() {
  const allVideos = await getAllVideoNotes();
  return {
    version: '2.0',
    exportedAt: Date.now(),
    videos: allVideos
  };
}

/**
 * 从 JSON 对象导入数据（用于恢复）
 * @param {Object} data - 导入的JSON数据
 * @param {string} mode - 'merge' 合并 | 'replace' 替换
 * @returns {Promise<{imported: number, skipped: number}>}
 */
async function importDataFromJSON(data, mode) {
  if (!data || !data.videos || !Array.isArray(data.videos)) {
    throw new Error('无效的数据格式');
  }

  let imported = 0, skipped = 0;

  if (mode === 'replace') {
    await clearAllNotesFromStorage();
  }

  const existing = mode === 'merge' ? await getAllVideoNotes() : [];
  const existingIds = new Set();
  existing.forEach(v => v.notes.forEach(n => existingIds.add(n.id)));

  const result = await chrome.storage.local.get('videoIndex');
  const videoIndex = mode === 'replace' ? [] : (result.videoIndex || []);

  for (const video of data.videos) {
    const key = `video_${video.videoId}`;
    const existResult = await chrome.storage.local.get(key);
    const videoData = existResult[key] || {
      videoId: video.videoId,
      videoTitle: video.videoTitle || '',
      videoUrl: video.videoUrl || '',
      notes: []
    };

    for (const note of video.notes) {
      if (mode === 'merge' && existingIds.has(note.id)) {
        skipped++;
        continue;
      }
      videoData.notes.push(note);
      imported++;
    }

    if (!videoIndex.includes(video.videoId)) {
      videoIndex.push(video.videoId);
    }
    await chrome.storage.local.set({ [key]: videoData });
  }

  await chrome.storage.local.set({ videoIndex });
  return { imported, skipped };
}

/**
 * 迁移旧格式笔记到新的 videoId 分类存储格式
 */
async function migrateOldNotes() {
  try {
    const result = await chrome.storage.local.get(['notes', 'videoIndex']);
    if (result.videoIndex || !result.notes || result.notes.length === 0) return;

    console.log(`[B站笔记] 迁移 ${result.notes.length} 条旧格式笔记...`);
    const videoMap = {};
    const videoIndex = [];

    result.notes.forEach(note => {
      const videoId = getVideoId(note.videoUrl) || 'unknown';
      if (!videoMap[videoId]) {
        videoMap[videoId] = { videoId, videoTitle: note.videoTitle || '', videoUrl: note.videoUrl || '', notes: [] };
        videoIndex.push(videoId);
      }
      videoMap[videoId].notes.push({
        id: `note_${note.id || Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        videoId, videoTitle: note.videoTitle || '', timestamp: note.timestamp || 0,
        formattedTime: formatTimestamp(note.timestamp || 0), content: note.content || '',
        screenshot: note.screenshot || null, tags: parseTags(note.content), createdAt: note.createdAt || Date.now()
      });
    });

    const saveData = { videoIndex };
    Object.keys(videoMap).forEach(id => { saveData[`video_${id}`] = videoMap[id]; });
    await chrome.storage.local.set(saveData);
    await chrome.storage.local.remove('notes');
    console.log(`[B站笔记] 迁移完成，共 ${videoIndex.length} 个视频`);
  } catch (error) {
    console.error('[B站笔记] 迁移失败:', error);
  }
}
