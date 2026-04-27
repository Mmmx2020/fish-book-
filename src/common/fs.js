// 在主进程中创建一个供渲染进程调用的 API
const { ipcMain, shell } = require('electron');
const fs = require('fs');
const jschardet = require('jschardet');
const iconv = require('iconv-lite');
const path = require('path');
ipcMain.handle('read-file', async (event, fileName, start, end) => {
    const filePath = path.join(__dirname, '../books', fileName);

    try {
        const fileContent = await readFile(filePath, {
            start,
            end,
        });
        return fileContent;
    } catch (error) {
        console.error(error);
        return null;
    }
});
ipcMain.handle('read-file-total-words', async (event, fileName) => {
    const filePath = path.join(__dirname, '../books', fileName);
    console.log(filePath);
    try {
        const fileContent = await readFile(filePath);
        return fileContent.length;
    } catch (error) {
        console.error(error);
        return null;
    }
});
ipcMain.handle('open-books-folder', async event => {
    const filePath = path.join(__dirname, '../books');
    try {
        shell.openPath(filePath);
    } catch (error) {
        console.error(error);
        return null;
    }
});

// 文件内容缓存
const fileCache = new Map();

// 读取文件内容，并按照检测到的编码进行解码
async function readFile(filePath, { start = 0, end = Infinity } = {}, encoding = 'utf-8') {
    // 检查缓存
    if (fileCache.has(filePath)) {
        const cachedContent = fileCache.get(filePath);
        return cachedContent.substr(start, end);
    }
    
    const buffer = await readBuffer(filePath);
    const { encoding: detectedEncoding } = jschardet.detect(buffer);
    const content = iconv.decode(buffer, detectedEncoding || encoding);
    
    // 缓存文件内容
    fileCache.set(filePath, content);
    
    return content.substr(start, end);
}

// 读取文件的二进制数据
function readBuffer(filePath) {
    return new Promise((resolve, reject) => {
        const stream = fs.createReadStream(filePath);
        const chunks = [];

        stream.on('error', error => {
            console.error(error);
            reject(error);
        });

        stream.on('data', chunk => {
            chunks.push(chunk);
        });

        stream.on('end', () => {
            const buffer = Buffer.concat(chunks);
            resolve(buffer);
        });
    });
}

// 提取章节信息
ipcMain.handle('extract-chapters', async (event, fileName) => {
    const filePath = path.join(__dirname, '../books', fileName);
    
    try {
        const fileContent = await readFile(filePath);
        const chapters = extractChapters(fileContent);
        return chapters;
    } catch (error) {
        console.error(error);
        return [];
    }
});

// 搜索章节
ipcMain.handle('search-chapters', async (event, fileName, keyword) => {
    const filePath = path.join(__dirname, '../books', fileName);
    
    try {
        const fileContent = await readFile(filePath);
        const chapters = extractChapters(fileContent);
        const filteredChapters = chapters.filter(chapter => 
            chapter.title.includes(keyword)
        );
        return filteredChapters;
    } catch (error) {
        console.error(error);
        return [];
    }
});

// 跳转到指定章节
ipcMain.handle('jump-to-chapter', async (event, fileName, chapterIndex) => {
    const filePath = path.join(__dirname, '../books', fileName);
    
    try {
        const fileContent = await readFile(filePath);
        const chapters = extractChapters(fileContent);
        if (chapterIndex >= 0 && chapterIndex < chapters.length) {
            return chapters[chapterIndex].start;
        }
        return 0;
    } catch (error) {
        console.error(error);
        return 0;
    }
});

// 提取章节的辅助函数
function extractChapters(content) {
    const chapters = [];
    // 匹配常见的章节格式，如「第一章」、「第1章」、「第一章 标题」等
    const chapterRegex = /^(第[一二三四五六七八九十百千]+章|第\d+章)[\s\S]*?(?=^(第[一二三四五六七八九十百千]+章|第\d+章|$))/gm;
    let match;
    let lastIndex = 0;
    
    while ((match = chapterRegex.exec(content)) !== null) {
        const title = match[0].split('\n')[0].trim();
        const start = match.index;
        const end = chapterRegex.lastIndex;
        
        chapters.push({
            title,
            start,
            end
        });
        
        lastIndex = end;
    }
    
    // 如果没有匹配到章节，返回整个内容作为一个章节
    if (chapters.length === 0) {
        chapters.push({
            title: '全文',
            start: 0,
            end: content.length
        });
    }
    
    return chapters;
}
