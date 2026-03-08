/**
 * exportMarkdown.js - Markdown 导出模块
 * 
 * 生成 Obsidian / Notion 兼容的 Markdown 格式笔记。
 * 截图以内嵌 base64 图片方式嵌入。
 */

/**
 * 生成 Markdown 格式导出字符串
 * @param {Object[]} allVideoNotes
 * @returns {string}
 */
function generateExportMarkdown(allVideoNotes) {
  let md = `# B站视频笔记\n\n`;
  md += `> 导出时间：${new Date().toLocaleString('zh-CN')}\n\n`;

  allVideoNotes.forEach(video => {
    const sortedNotes = [...video.notes].sort((a, b) => a.timestamp - b.timestamp);
    const title = video.videoTitle || '未知视频';

    md += `## ${title}\n\n`;
    if (video.videoUrl) {
      md += `🔗 [观看链接](${video.videoUrl})\n\n`;
    }

    sortedNotes.forEach(note => {
      const time = note.formattedTime || formatTimestamp(note.timestamp);
      md += `### ${time}\n\n`;
      md += `${note.content}\n\n`;

      if (note.tags && note.tags.length > 0) {
        md += `标签：${note.tags.map(t => `\`#${t}\``).join(' ')}\n\n`;
      }

      if (note.screenshot) {
        const clean = note.screenshot.replace(/\s/g, '');
        md += `![截图 ${time}](data:image/jpeg;base64,${clean})\n\n`;
      }

      md += `---\n\n`;
    });
  });

  md += `*由 B站笔记插件 生成*\n`;
  return md;
}
