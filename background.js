// 检查插件是否已加载
async function checkPluginLoaded(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        return window.BILIBILI_NOTE_PLUGIN_LOADED === true;
      }
    });
    return results && results[0] && results[0].result === true;
  } catch (error) {
    console.log('检查插件加载状态失败:', error);
    return false;
  }
}

// 处理快捷键命令
chrome.commands.onCommand.addListener((command) => {
  if (command === 'open-note-input') {
    // 获取当前活动标签页
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      if (tabs[0] && tabs[0].id && tabs[0].url) {
        // 检查是否为B站页面
        const url = tabs[0].url;
        console.log('当前标签页URL:', url);
        const isBilibiliPage = url.includes('bilibili.com');
        if (!isBilibiliPage) {
          console.log('当前标签页不是B站页面，不发送消息');
          return;
        }
        
        // 检查插件是否已加载
        const isLoaded = await checkPluginLoaded(tabs[0].id);
        if (!isLoaded) {
          console.warn('插件未加载，尝试重新注入content script');
          // 尝试重新注入content script
          try {
            await chrome.scripting.executeScript({
              target: { tabId: tabs[0].id },
              files: ['content.js']
            });
            // 等待一小段时间让content script初始化
            await new Promise(resolve => setTimeout(resolve, 100));
          } catch (injectError) {
            console.error('重新注入content script失败:', injectError);
            return;
          }
        }
        
        // 发送消息给content script打开输入框
        chrome.tabs.sendMessage(tabs[0].id, { action: 'openNoteInput' })
          .then(() => {
            console.log('消息发送成功');
          })
          .catch((error) => {
            console.warn('无法打开笔记输入框，请确保在B站视频页面并使用最新版本Chrome');
          });
      }
    });
  }
});

// 监听来自content script的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'saveNote') {
    // 保存笔记到存储
    saveNoteToStorage(message.note, sendResponse);
    return true; // 保持消息通道开放，用于异步响应
  } else if (message.action === 'getNotes') {
    // 获取所有笔记
    getAllNotes(sendResponse);
    return true; // 保持消息通道开放，用于异步响应
  } else if (message.action === 'exportNotes') {
    // 导出笔记为 HTML（截图内联）
    exportNotesToHTML(sendResponse);
    return true;
  } else if (message.action === 'deleteNote') {
    // 删除笔记
    deleteNoteFromStorage(message.noteId, sendResponse);
    return true;
  }
});

// 保存笔记到chrome.storage.local
async function saveNoteToStorage(note, callback) {
  try {
    const result = await chrome.storage.local.get('notes');
    const notes = result.notes || [];
    note.id = Date.now(); // 使用时间戳作为ID
    notes.push(note);
    await chrome.storage.local.set({ notes });
    console.log('笔记保存成功:', note);
    if (callback) callback({ success: true });
  } catch (error) {
    console.error('保存笔记失败:', error);
    if (callback) callback({ success: false, error: error.message });
  }
}

// 获取所有笔记
async function getAllNotes(callback) {
  try {
    const result = await chrome.storage.local.get('notes');
    const notes = result.notes || [];
    callback({ success: true, notes });
  } catch (error) {
    console.error('获取笔记失败:', error);
    callback({ success: false, error: error.message });
  }
}

// 导出笔记为 HTML（截图正确内联在每条笔记中）
async function exportNotesToHTML(callback) {
  try {
    const result = await chrome.storage.local.get('notes');
    const notes = result.notes || [];

    console.log(`导出笔记: 找到 ${notes.length} 条笔记`);

    if (notes.length === 0) {
      callback({ success: true, html: '', empty: true, noteCount: 0 });
      return;
    }

    // 按视频分组
    const videoGroups = {};
    notes.forEach(note => {
      const key = note.videoTitle || '未知视频';
      if (!videoGroups[key]) {
        videoGroups[key] = { title: key, url: note.videoUrl || '', notes: [] };
      }
      videoGroups[key].notes.push(note);
    });

    let html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>B站视频笔记</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
    background: #f5f6f7; color: #222; line-height: 1.6; padding: 32px 16px;
  }
  .page { max-width: 800px; margin: 0 auto; }
  .page-header {
    text-align: center; margin-bottom: 32px; padding: 24px;
    background: linear-gradient(135deg, #fb7299, #fc9db7); border-radius: 12px; color: #fff;
  }
  .page-header h1 { font-size: 24px; font-weight: 700; margin-bottom: 6px; }
  .page-header .meta { font-size: 13px; opacity: .85; }
  .video-group { margin-bottom: 28px; }
  .video-title {
    font-size: 16px; font-weight: 600; color: #fb7299; margin-bottom: 12px;
    padding-bottom: 8px; border-bottom: 2px solid #fb729930;
  }
  .video-title a { color: inherit; text-decoration: none; }
  .video-title a:hover { text-decoration: underline; }
  .note-card {
    background: #fff; border-radius: 10px; padding: 20px; margin-bottom: 14px;
    box-shadow: 0 1px 4px rgba(0,0,0,.06); border: 1px solid #eee;
  }
  .note-card .note-top {
    display: flex; align-items: center; gap: 10px; margin-bottom: 10px;
  }
  .note-card .timestamp {
    background: #fb7299; color: #fff; font-family: 'Cascadia Code', 'Fira Code', monospace;
    font-size: 12px; padding: 3px 10px; border-radius: 20px; font-weight: 600;
  }
  .note-card .date { font-size: 12px; color: #999; }
  .note-card .content {
    font-size: 15px; color: #333; white-space: pre-wrap; word-break: break-word;
    margin-bottom: 12px; line-height: 1.7;
  }
  .note-card .screenshot {
    border-radius: 8px; overflow: hidden; border: 1px solid #eee;
  }
  .note-card .screenshot img {
    display: block; width: 100%; height: auto;
  }
  .footer {
    text-align: center; font-size: 12px; color: #bbb; margin-top: 32px; padding-top: 16px;
    border-top: 1px solid #eee;
  }
</style>
</head>
<body>
<div class="page">
  <div class="page-header">
    <h1>B站视频笔记</h1>
    <div class="meta">导出时间: ${new Date().toLocaleString('zh-CN')} · 共 ${notes.length} 条笔记</div>
  </div>
`;

    Object.values(videoGroups).forEach(group => {
      // 按时间戳排序
      group.notes.sort((a, b) => a.timestamp - b.timestamp);

      html += `  <div class="video-group">\n`;
      if (group.url) {
        html += `    <div class="video-title"><a href="${escapeAttr(group.url)}" target="_blank">${escapeHTML(group.title)}</a></div>\n`;
      } else {
        html += `    <div class="video-title">${escapeHTML(group.title)}</div>\n`;
      }

      group.notes.forEach(note => {
        html += `    <div class="note-card">\n`;
        html += `      <div class="note-top">\n`;
        html += `        <span class="timestamp">${formatTimestamp(note.timestamp)}</span>\n`;
        html += `        <span class="date">${new Date(note.createdAt).toLocaleString('zh-CN')}</span>\n`;
        html += `      </div>\n`;
        html += `      <div class="content">${escapeHTML(note.content)}</div>\n`;

        // 截图紧跟笔记内容
        if (note.screenshot) {
          const clean = note.screenshot.replace(/\s/g, '');
          html += `      <div class="screenshot"><img src="data:image/jpeg;base64,${clean}" alt="截图"></div>\n`;
        }

        html += `    </div>\n`;
      });

      html += `  </div>\n`;
    });

    html += `  <div class="footer">由 B站笔记插件 生成</div>\n`;
    html += `</div>\n</body>\n</html>`;

    callback({ success: true, html, empty: false, noteCount: notes.length });
  } catch (error) {
    console.error('导出笔记失败:', error);
    callback({ success: false, error: error.message });
  }
}

// 删除笔记
async function deleteNoteFromStorage(noteId, callback) {
  try {
    const result = await chrome.storage.local.get('notes');
    let notes = result.notes || [];
    const initialLength = notes.length;
    notes = notes.filter(note => note.id !== noteId);
    
    if (notes.length < initialLength) {
      await chrome.storage.local.set({ notes });
      callback({ success: true });
    } else {
      callback({ success: false, error: '未找到笔记' });
    }
  } catch (error) {
    console.error('删除笔记失败:', error);
    callback({ success: false, error: error.message });
  }
}

// 格式化时间戳 (秒转换为 HH:MM:SS)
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

// HTML 转义
function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
