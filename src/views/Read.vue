<template>
    <div>
        <div class="read-board" :style="{ backgroundColor: `${textBgColor}` }">
            <div
                class="content"
                :style="{ fontSize: fontSize + 'px', letterSpacing: letterSpacing + 'px', lineHeight: lineHeight + 'px' }"
                ref="contentRef"
            >
                <span :style="{ color: `${textColor}` }" ref="textRef">
                    {{ errorMessage }}
                    {{ fileContent }}
                </span>
            </div>
            <div class="progress" v-if="theBook" :style="{ color: `${textColor}`, opacity: 0.7 }">
                {{ theBook.bookProgress }}%
            </div>
            <div class="chapter-search" :style="{ color: `${textColor}` }">
                <el-popover
                    placement="bottom"
                    width="300"
                    trigger="click"
                >
                    <div class="search-content">
                        <el-input
                            v-model="searchKeyword"
                            placeholder="搜索章节"
                            @input="handleSearch"
                            clearable
                        >
                            <el-button
                                slot="append"
                                icon="el-icon-search"
                                @click="handleSearch"
                            ></el-button>
                        </el-input>
                        <div class="chapter-list" v-if="chapters.length > 0">
                            <div
                                v-for="(chapter, index) in filteredChapters"
                                :key="index"
                                class="chapter-item"
                                @click="jumpToChapter(index)"
                            >
                                {{ chapter.title }}
                            </div>
                        </div>
                        <div v-else class="no-chapters">
                            未找到章节
                        </div>
                    </div>
                    <el-button
                        slot="reference"
                        :style="{ color: `${textColor}`, opacity: 0.7 }"
                    >
                        <i class="el-icon-search"></i>
                    </el-button>
                </el-popover>
            </div>
            <div class="close" @click="close" :style="{ color: `${textColor}`, opacity: 0.7 }">
                <i class="el-icon-close"></i>
            </div>
        </div>
    </div>
</template>

<script>
const { ipcRenderer } = window.require('electron');
import { mapState } from 'vuex';
import { getSysConfig, setSysConfig } from '@/estore/estore.js';

export default {
    data() {
        return {
            fileContent: '',
            errorMessage: '',
            bookInfo: {},
            currentBookInfo: {},
            currentBookIndex: null,
            searchKeyword: '',
            chapters: [],
            filteredChapters: [],
            fullContent: '', // 存储完整的文件内容
            resizeTimeout: null, // 防抖定时器
            isAdjusting: false, // 防止重复调整
        };
    },
    computed: {
        ...mapState({
            currentBookName: state => state.sys.currentBookName,
            booksInfo: state => state.sys.booksInfo,
            time: state => state.sys.time,
            textColor: state => state.sys.textColor,
            textBgColor: state => state.sys.textBgColor,
            wordsPerPage: state => state.sys.wordsPerPage,
            fontSize: state => state.sys.fontSize,
            letterSpacing: state => state.sys.letterSpacing,
        }),
        theBook() {
            return this.booksInfo[this.currentBookIndex];
        },
        lineHeight() {
            // 计算行高，默认为字体大小的1.5倍
            return this.fontSize * 1.5;
        },
    },
    watch: {
        time: async function () {
            // console.log(this.time);
            const currentBookInfo = this.findBookIndex(this.booksInfo, this.currentBookName);
            // console.log(currentBookInfo);
            this.currentBookIndex = currentBookInfo.index;
            this.handleBookTotalWords();
            this.loadFileContent();
            this.loadChapters();
        },
        currentBookName: async function () {
            await this.loadChapters();
        },
    },
    methods: {
        close() {
            ipcRenderer.send('window-min');
        },
        async findBookByName(bookName) {
            let booksInfo = await getSysConfig('booksInfo');
            return booksInfo.find(book => book.bookName === bookName);
        },
        async loadFileContent() {
            const start = this.theBook.start;

            try {
                const fileContent = await ipcRenderer.invoke(
                    'read-file',
                    this.currentBookName,
                    start,
                    this.wordsPerPage
                );
                if (!fileContent.replace(/\s+/g, '').length) {
                    this.errorMessage = '这本书你已经读完了，针不戳 ~';
                    this.fileContent = '';
                    this.theBook.start = Math.max(0, this.theBook.start - this.wordsPerPage);
                    await setSysConfig('booksInfo', this.booksInfo);
                } else {
                    this.errorMessage = '';
                    this.fileContent = fileContent;
                    console.log(this.theBook);
                    const position =
                        ((this.theBook.start + this.wordsPerPage) * 100) / this.theBook.total;
                    console.log(position);
                    this.theBook.bookProgress =
                        Number(position.toFixed(2)) > 100 ? 100 : Number(position.toFixed(2));
                    // 自动记录阅读进度
                    await setSysConfig('booksInfo', this.booksInfo);
                }
            } catch (error) {
                console.error(error);
                this.errorMessage = '读取文件时发生错误';
            }
        },
        findBookIndex(booksInfo, bookName) {
            for (let i = 0; i < booksInfo.length; i++) {
                if (booksInfo[i].bookName === bookName) {
                    console.log(booksInfo[i]);
                    return {
                        index: i,
                        ...booksInfo[i],
                    };
                }
            }
            return -1;
        },
        async turnPage(isNext) {
            const theBook = this.theBook;
            theBook.start = Math.max(
                theBook.start + (isNext ? this.wordsPerPage : -this.wordsPerPage),
                0
            );
            await setSysConfig('booksInfo', this.booksInfo);
            this.loadFileContent();
        },
        async init() {
            ipcRenderer.on('next-page', () => {
                // console.log('下一页');
                this.turnPage(true);
            });
            ipcRenderer.on('pre-page', () => {
                // console.log('上一页');
                this.turnPage(false);
            });
            ipcRenderer.on('show-hide-readWin', async () => {
                // console.log('显示/隐藏窗口切换');
                ipcRenderer.send('readWin-toggle');
            });
            await this.loadChapters();
        },
        async loadChapters() {
            if (!this.currentBookName) return;
            
            try {
                const chapters = await ipcRenderer.invoke('extract-chapters', this.currentBookName);
                this.chapters = chapters;
                this.filteredChapters = chapters;
            } catch (error) {
                console.error('加载章节失败:', error);
            }
        },
        async handleSearch() {
            if (!this.currentBookName) return;
            
            try {
                const filteredChapters = await ipcRenderer.invoke('search-chapters', this.currentBookName, this.searchKeyword);
                this.filteredChapters = filteredChapters;
            } catch (error) {
                console.error('搜索章节失败:', error);
            }
        },
        async jumpToChapter(index) {
            if (!this.currentBookName) return;
            
            try {
                const startPosition = await ipcRenderer.invoke('jump-to-chapter', this.currentBookName, index);
                this.theBook.start = startPosition;
                await setSysConfig('booksInfo', this.booksInfo);
                this.loadFileContent();
            } catch (error) {
                console.error('跳转到章节失败:', error);
            }
        },
        async handleBookTotalWords() {
            try {
                const bookTotalWords = await ipcRenderer.invoke(
                    'read-file-total-words',
                    this.currentBookName
                );
                console.log(bookTotalWords);
                this.theBook.total = bookTotalWords;
            } catch (error) {
                console.error(error);
                this.errorMessage = '读取文件时发生错误';
            }
        },
        initEventListeners() {
            // 立即绑定事件，不使用延迟
            console.log('Initializing event listeners');
            
            // 直接在 window 对象上绑定事件，确保能够捕获所有鼠标滚轮事件
            window.removeEventListener('wheel', this.handleWheelGlobal);
            window.removeEventListener('contextmenu', this.handleContextMenuGlobal);
            
            // 全局鼠标滚轮事件处理
            this.handleWheelGlobal = (e) => {
                // 检查事件目标是否在阅读界面内
                const readBoardElement = document.querySelector('.read-board');
                if (readBoardElement && readBoardElement.contains(e.target)) {
                    e.preventDefault();
                    console.log('Global wheel event captured:', e.deltaY);
                    if (e.deltaY > 0) {
                        // 向下滚动，下一页
                        this.turnPage(true);
                    } else {
                        // 向上滚动，上一页
                        this.turnPage(false);
                    }
                }
            };
            
            // 全局右键菜单事件处理
            this.handleContextMenuGlobal = (e) => {
                // 检查事件目标是否在阅读界面内
                const readBoardElement = document.querySelector('.read-board');
                if (readBoardElement && readBoardElement.contains(e.target)) {
                    e.preventDefault();
                    console.log('Global context menu event captured');
                    this.showContextMenu(e.clientX, e.clientY);
                }
            };
            
            // 绑定全局事件监听器
            window.addEventListener('wheel', this.handleWheelGlobal, { passive: false });
            window.addEventListener('contextmenu', this.handleContextMenuGlobal);
            console.log('Global event listeners added');
        },
        showContextMenu(x, y) {
            console.log('Showing context menu with chapters:', this.chapters);
            if (!this.chapters || this.chapters.length === 0) {
                console.log('No chapters available');
                return;
            }
            
            try {
                const electron = window.require('electron');
                const remote = electron.remote;
                console.log('Remote module loaded:', remote);
                
                const Menu = remote.Menu;
                const MenuItem = remote.MenuItem;
                
                const menu = new Menu();
                
                // 添加章节菜单项
                this.chapters.forEach((chapter, index) => {
                    menu.append(new MenuItem({
                        label: chapter.title,
                        click: () => {
                            console.log('Jump to chapter:', index, chapter.title);
                            this.jumpToChapter(index);
                        }
                    }));
                });
                
                // 添加分隔线和关闭菜单
                menu.append(new MenuItem({ type: 'separator' }));
                menu.append(new MenuItem({
                    label: '关闭',
                    role: 'close'
                }));
                
                menu.popup({
                    x: x,
                    y: y
                });
                console.log('Context menu shown');
            } catch (error) {
                console.error('Error showing context menu:', error);
            }
        },
    },
    mounted() {
        this.init();
        this.initEventListeners();
    },
};
</script>

<style lang="scss">
.read-board {
    width: calc(100vw - 20px);
    height: 100vh;
    color: #fff;
    margin: 0;
    line-height: 40px;
    padding: 0 10px;
    overflow: hidden;
    display: flex;
    justify-content: space-between;

    -webkit-user-select: auto;
    .content {
        width: calc(100vw - 30px);
        -webkit-app-region: drag;
    }
}
.el-main {
    margin: 0 !important;
    padding: 0 !important;
}
.close {
    position: absolute;
    right: 0;
    color: #666;
    width: 30px;
    text-align: center;
    // background-color: #fff;
}
.close:hover {
    transform: scale(1.2);
    transition: all 0.2s;
    -webkit-app-region: no-drag;
}
.progress {
    margin-right: 24px;
}
.chapter-search {
    margin-right: 10px;
    .el-button {
        background-color: rgba(255, 255, 255, 1) !important;
    }
}
.search-content {
    padding: 10px;
}
.chapter-list {
    max-height: 200px;
    overflow-y: auto;
    margin-top: 10px;
}
.chapter-item {
    padding: 8px 10px;
    cursor: pointer;
    border-bottom: 1px solid #f0f0f0;
    &:hover {
        background-color: #f5f7fa;
    }
}
.no-chapters {
    padding: 20px;
    text-align: center;
    color: #999;
}
</style>
