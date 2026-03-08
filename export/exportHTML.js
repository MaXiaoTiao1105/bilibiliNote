/**
 * exportHTML.js - HTML导出模块
 * 
 * 将笔记导出为带样式的HTML文件：
 * - 卡片式布局 + 时间轴风格
 * - 截图紧跟对应笔记，自适应宽度
 * - 标签显示为胶囊样式
 * - 按视频分组，按时间排序
 * - 完整内嵌CSS，无外部依赖
 */

/**
 * 生成导出用的HTML文档字符串
 * @param {Object[]} allVideoNotes - 所有视频笔记数据数组，每项 { videoId, videoTitle, videoUrl, notes: [...] }
 * @returns {string} 完整HTML文档字符串
 */
function generateExportHTML(allVideoNotes) {
  // 收集所有笔记统计
  let totalNotes = 0;
  let totalScreenshots = 0;
  allVideoNotes.forEach(v => {
    v.notes.forEach(n => {
      totalNotes++;
      if (n.screenshot) totalScreenshots++;
    });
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

  /* 页头 */
  .page-header {
    text-align: center; margin-bottom: 32px; padding: 28px;
    background: linear-gradient(135deg, #fb7299, #fc9db7); border-radius: 14px; color: #fff;
  }
  .page-header h1 { font-size: 24px; font-weight: 700; margin-bottom: 6px; }
  .page-header .meta { font-size: 13px; opacity: .85; }
  .page-header .stats { display: flex; gap: 20px; justify-content: center; margin-top: 12px; font-size: 13px; }
  .page-header .stats span { opacity: .9; }

  /* 视频分组 */
  .video-group { margin-bottom: 32px; }
  .video-title {
    font-size: 16px; font-weight: 600; color: #fb7299; margin-bottom: 14px;
    padding-bottom: 8px; border-bottom: 2px solid #fb729930;
  }
  .video-title a { color: inherit; text-decoration: none; }
  .video-title a:hover { text-decoration: underline; }

  /* 时间轴 */
  .timeline-export { position: relative; padding-left: 24px; }
  .timeline-export::before {
    content: ''; position: absolute; left: 6px; top: 0; bottom: 0;
    width: 2px; background: #fb729940;
  }

  /* 笔记卡片 */
  .note-card {
    position: relative; background: #fff; border-radius: 10px; padding: 20px;
    margin-bottom: 16px; box-shadow: 0 1px 4px rgba(0,0,0,.06); border: 1px solid #eee;
  }
  .note-card::before {
    content: ''; position: absolute; left: -22px; top: 24px;
    width: 10px; height: 10px; border-radius: 50%;
    background: #fb7299; border: 2px solid #fff; box-shadow: 0 0 0 2px #fb729940;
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

  /* 标签 */
  .note-card .tags { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .note-card .tag {
    display: inline-block; background: #fff0f3; color: #fb7299;
    font-size: 11px; padding: 2px 8px; border-radius: 10px; font-weight: 500;
  }

  /* 截图 */
  .note-card .screenshot {
    border-radius: 8px; overflow: hidden; border: 1px solid #eee;
  }
  .note-card .screenshot img {
    display: block; width: 100%; height: auto;
  }

  /* 页脚 */
  .footer {
    text-align: center; font-size: 12px; color: #bbb; margin-top: 32px;
    padding-top: 16px; border-top: 1px solid #eee;
  }
</style>
</head>
<body>
<div class="page">
  <div class="page-header">
    <h1>B站视频笔记</h1>
    <div class="meta">导出时间: ${new Date().toLocaleString('zh-CN')}</div>
    <div class="stats">
      <span>📝 ${totalNotes} 条笔记</span>
      <span>📸 ${totalScreenshots} 张截图</span>
      <span>🎬 ${allVideoNotes.length} 个视频</span>
    </div>
  </div>
`;

  // 遍历每个视频
  allVideoNotes.forEach(video => {
    // 按时间戳排序
    const sortedNotes = [...video.notes].sort((a, b) => a.timestamp - b.timestamp);

    html += `  <div class="video-group">\n`;

    // 视频标题
    if (video.videoUrl) {
      html += `    <div class="video-title"><a href="${escapeAttr(video.videoUrl)}" target="_blank">${escapeHTML(video.videoTitle || '未知视频')}</a></div>\n`;
    } else {
      html += `    <div class="video-title">${escapeHTML(video.videoTitle || '未知视频')}</div>\n`;
    }

    html += `    <div class="timeline-export">\n`;

    // 遍历笔记
    sortedNotes.forEach(note => {
      const time = note.formattedTime || formatTimestamp(note.timestamp);
      const date = new Date(note.createdAt).toLocaleString('zh-CN');

      html += `      <div class="note-card">\n`;
      html += `        <div class="note-top">\n`;
      html += `          <span class="timestamp">${time}</span>\n`;
      html += `          <span class="date">${date}</span>\n`;
      html += `        </div>\n`;
      html += `        <div class="content">${escapeHTML(note.content)}</div>\n`;

      // 标签
      if (note.tags && note.tags.length > 0) {
        html += `        <div class="tags">${note.tags.map(t => `<span class="tag">#${escapeHTML(t)}</span>`).join('')}</div>\n`;
      }

      // 截图紧跟笔记
      if (note.screenshot) {
        const clean = note.screenshot.replace(/\s/g, '');
        html += `        <div class="screenshot"><img src="data:image/jpeg;base64,${clean}" alt="截图"></div>\n`;
      }

      html += `      </div>\n`;
    });

    html += `    </div>\n`;
    html += `  </div>\n`;
  });

  html += `  <div class="footer">由 B站笔记插件 生成</div>\n`;
  html += `</div>\n</body>\n</html>`;

  return html;
}
