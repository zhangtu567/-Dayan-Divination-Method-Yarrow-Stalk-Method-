/**
 * 大衍筮法核心算法
 * 严格遵循朱熹《易学启蒙》筮仪
 * 分二、挂一、揲四、归奇 — 四营完成一变
 *
 * 重构版本：拖拽分堆 + 自动流程引擎 + 初爻余数可视化
 */

(function() {
    'use strict';

    // ==================== 状态管理 ====================
    const state = {
        isProcessing: false,
        isDragging: false,
        isFirstChange: true,

        stalkCount: 49,

        yaoIndex: 0,
        bianIndex: 0,

        leftCount: 0,
        rightCount: 0,

        yaoValues: [],
        movingYaoIndices: [],

        yaoTitles: ['初九', '九二', '九三', '九四', '九五', '上九'],
        yaoTitlesYin: ['初六', '六二', '六三', '六四', '六五', '上六']
    };

    // ==================== DOM 元素引用 ====================
    let elements = {};

    // ==================== 拖拽状态 ====================
    let dragStartX = 0;
    let currentSplitPoint = 0.5;
    let stalkPositions = [];
    let allStalks = [];

    // 分堆后左/右堆蓍草 DOM 元素
    let leftStalks = [];
    let rightStalks = [];

    // ==================== 初始化 ====================
    function init() {
        cacheElements();
        bindEvents();
        updateUI();
    }

    function cacheElements() {
        elements = {
            // 状态栏
            statusBar: document.getElementById('statusBar'),

            currentYaoPosition: document.getElementById('currentYaoPosition'),
            currentChangeNumber: document.getElementById('currentChangeNumber'),
            availableShiCao: document.getElementById('availableShiCao'),

            progressTitle: document.getElementById('progressTitle'),
            progressFill: document.getElementById('progressFill'),
            progressYao: document.getElementById('progressYao'),
            progressChange: document.getElementById('progressChange'),

            modeSelector: document.getElementById('modeSelector'),
            btnQuickDivination: document.getElementById('btnQuickDivination'),
            btnManualDivination: document.getElementById('btnManualDivination'),

            guayaPile: document.getElementById('guayaPile'),
            oneUnusedStalk: document.getElementById('oneUnusedStalk'),

            stalkBundleContainer: document.getElementById('stalkBundleContainer'),
            stalkBundle: document.getElementById('stalkBundle'),
            splitLine: document.getElementById('splitLine'),
            splitResult: document.getElementById('splitResult'),

            remainderPopup: document.getElementById('remainderPopup'),
            popupLeftRemainder: document.getElementById('popupLeftRemainder'),
            popupRightRemainder: document.getElementById('popupRightRemainder'),
            popupDiscard: document.getElementById('popupDiscard'),
            popupRemaining: document.getElementById('popupRemaining'),

            guaYiPanel: document.getElementById('guaYiPanel'),
            // 归奇小框（第一爻显示，2-6 爻隐藏）
            guiqiPanel: document.getElementById('guiqiPanel'),
            guiqiStalks: document.getElementById('guiqiStalks'),
            // 归奇框内计算信息行
            guiqiInfoDiscard: document.getElementById('guiqiInfoDiscard'),
            guiqiInfoRemaining: document.getElementById('guiqiInfoRemaining'),
            guiqiInfoDiv: document.getElementById('guiqiInfoDiv'),
            guiqiInfoYao: document.getElementById('guiqiInfoYao'),

            splitResultDisplay: document.getElementById('split-result-display'),

            instruction: document.getElementById('instruction'),
            clickPrompt: document.getElementById('clickPrompt'),
            dragPrompt: document.getElementById('dragPrompt'),
            dragError: document.getElementById('dragError'),
            btnGroup: document.getElementById('btnGroup'),
            startSplitBtn: document.getElementById('startSplitBtn'),

            resultDisplay: document.getElementById('resultDisplay'),
            yaoLinesDisplay: document.getElementById('yaoLinesDisplay'),

            processingOverlay: document.getElementById('processingOverlay'),
            quickProcessing: document.getElementById('quickProcessing'),
            completionOverlay: document.getElementById('completionOverlay'),
            completionSymbol: document.getElementById('completionSymbol'),
            completionName: document.getElementById('completionName'),
            viewResultBtn: document.getElementById('viewResultBtn'),

            toast: document.getElementById('toast')
        };
    }

    function bindEvents() {
        elements.btnQuickDivination.addEventListener('click', startQuickDivination);
        elements.btnManualDivination.addEventListener('click', startManualDivination);
        elements.startSplitBtn.addEventListener('click', startFirstChange);

        elements.stalkBundle.addEventListener('mousedown', handleDragStart);
        document.addEventListener('mousemove', handleDragMove);
        document.addEventListener('mouseup', handleDragEnd);

        elements.stalkBundle.addEventListener('touchstart', handleTouchStart, { passive: false });
        document.addEventListener('touchmove', handleTouchMove, { passive: false });
        document.addEventListener('touchend', handleTouchEnd);

        elements.viewResultBtn.addEventListener('click', viewResult);

        // ===== 全局活动时间追踪 =====
        function updateActivityTime() {
            localStorage.setItem('lastActivityTime', Date.now());
        }
        ['click', 'keydown', 'touchstart', 'scroll'].forEach(function(evt) {
            document.addEventListener(evt, updateActivityTime, { passive: true });
        });

        // 页面加载时检查 10 分钟超时
        var last = parseInt(localStorage.getItem('lastActivityTime') || '0', 10);
        if (!last || (Date.now() - last) > 10 * 60 * 1000) {
            window.location.href = 'index.html';
            return;
        }
        updateActivityTime();
    }

    // ==================== 模式选择 ====================
    function startQuickDivination() {
        if (state.isProcessing) return;

        elements.modeSelector.style.display = 'none';
        if (elements.statusBar) elements.statusBar.style.display = 'flex';
        elements.quickProcessing.classList.add('visible');
        elements.instruction.textContent = '演算中...';

        state.isProcessing = true;

        setTimeout(() => {
            quickDivination();
        }, 300);
    }

    function startManualDivination() {
        if (state.isProcessing) return;

        elements.modeSelector.style.display = 'none';
        if (elements.statusBar) elements.statusBar.style.display = 'flex';
        elements.stalkBundleContainer.style.display = 'block';
        elements.btnGroup.style.display = 'flex';
        elements.btnGroup.style.justifyContent = 'center';

        elements.stalkBundle.style.pointerEvents = 'none';

        elements.instruction.innerHTML = '蓍草五十，其用四十有九';

        state.stalkCount = 50;
        state.isFirstChange = true;
        renderStalkBundle(50);
    }

    // ===== 点击驱动模式工具 =====
    // 当前是否处于"等待点击"状态
    let isWaitingForClick = false;

    // 显示点击提示（文字渐显），点击页面任意位置触发下一步）
    function showClickPrompt(text, onClick) {
        isWaitingForClick = true;
        const el = elements.clickPrompt;
        el.innerHTML = '<span class="hint-part">任意位置点击</span>' +
            '<span style="margin-left:1.5em"> ' + text.replace(/→$/, '') + ' <span class="arrow">→</span></span>';
        setTimeout(() => { el.classList.add('visible'); }, 50);

        // 一次性点击监听：页面任意位置
        const handler = (e) => {
            if (!isWaitingForClick) return;
            // 忽略 click-prompt 本身的点击（避免重复触发）
            if (e.target.closest && e.target.closest('#clickPrompt')) return;
            isWaitingForClick = false;
            document.removeEventListener('click', handler);
            el.classList.remove('visible');
            setTimeout(() => {
                el.innerHTML = '';
                if (onClick) onClick();
            }, 300);  // 等渐隐完成后回调
        };
        // 用 setTimeout 避免当前 click 事件被立即捕获
        setTimeout(() => { document.addEventListener('click', handler); }, 50);
    }

    // 隐藏点击提示（供其他流程主动取消）
    function hideClickPrompt() {
        isWaitingForClick = false;
        elements.clickPrompt.classList.remove('visible');
        elements.clickPrompt.innerHTML = '';
    }

    function startFirstChange() {
        if (state.isProcessing) return;

        state.isProcessing = true;
        elements.btnGroup.style.display = 'none';
        elements.stalkBundle.style.pointerEvents = 'auto';

        elements.guayaPile.style.display = 'flex';
        // 先显示"其一不用"文字，与动画匹配
        elements.instruction.innerHTML = '「<strong>其一不用</strong>」：《易》曰"蓍草五十，其用四十有九"。从50根中取出1根象征太极，放在一旁不用，剩余49根用于演算。';

        animateExtractOneStalk(() => {
            state.stalkCount = 49;
            updateUI();

            setTimeout(() => {
                // ===== 点击驱动：guayaPile 保留，等用户点击后才渐隐 =====
                elements.instruction.innerHTML = '「<strong>其一不用</strong>」：《易》曰"蓍草五十，其用四十有九"。从50根中取出1根象征太极，放在一旁不用，剩余49根用于演算。';
                elements.instruction.style.opacity = '0';
                setTimeout(() => { elements.instruction.style.opacity = '1'; }, 50);
                showClickPrompt('开始演算 →', () => {
                    // 点击后：guayaPile 渐隐（opacity 0.5s），然后进入分二
                    elements.guayaPile.style.transition = 'opacity 0.5s ease';
                    elements.guayaPile.style.opacity = '0';
                    setTimeout(() => {
                        elements.guayaPile.style.display = 'none';
                        elements.guayaPile.style.opacity = '';
                        elements.guayaPile.style.transition = '';
                        elements.oneUnusedStalk.classList.remove('show');

                        state.isFirstChange = false;
                        state.isProcessing = false;
                        renderStalkBundle(49);
                        elements.instruction.innerHTML = '「<strong>分二</strong>」：将49根蓍草随手分为左右两堆，象征天与地。';
                        // 显示拖拽提示（分二阶段）
                        if (elements.dragPrompt) {
                            elements.dragPrompt.innerHTML = '请拖拽进行分堆（随手分为两堆即可，尽量不要差别太大）';
                            setTimeout(() => { elements.dragPrompt.classList.add('visible'); }, 50);
                        }
                    }, 500);
                });
            }, 1000);
        });
    }

    // ==================== 蓍草捆渲染 ====================
    function renderStalkBundle(count) {
        const bundle = elements.stalkBundle;
        const bundleWidth = bundle.offsetWidth || 480;

        const existingStalks = bundle.querySelectorAll('.stalk');
        existingStalks.forEach(s => s.remove());
        allStalks = [];
        leftStalks = [];
        rightStalks = [];

        elements.splitLine.classList.remove('visible');
        elements.splitResult.classList.remove('visible');

        stalkPositions = [];
        const stalkWidth = 4;
        const totalWidth = count * stalkWidth;
        const startX = (bundleWidth - totalWidth) / 2;

        for (let i = 0; i < count; i++) {
            const stalk = document.createElement('div');
            stalk.className = 'stalk';

            const height = 120 + Math.random() * 30;
            const rotation = (Math.random() - 0.5) * 6;

            const x = startX + i * stalkWidth;

            stalk.style.height = height + 'px';
            stalk.style.left = x + 'px';
            stalk.style.bottom = '10px';
            stalk.style.transform = `rotate(${rotation}deg)`;
            stalk.style.transition = 'transform 0.15s ease-out';
            stalk.dataset.index = i;

            stalkPositions.push({
                index: i,
                originalX: x,
                x: x,
                rotation: rotation,
                height: height
            });

            allStalks.push(stalk);
            bundle.appendChild(stalk);
        }

        currentSplitPoint = 0.5;
    }

    function animateExtractOneStalk(callback) {
        const bundle = elements.stalkBundle;
        const stalks = bundle.querySelectorAll('.stalk');

        if (stalks.length === 0) {
            elements.oneUnusedStalk.classList.add('show');
            if (callback) callback();
            return;
        }

        const middleIndex = Math.floor(stalks.length / 2);
        const extractStalk = stalks[middleIndex];

        const startRect = extractStalk.getBoundingClientRect();
        const targetRect = elements.oneUnusedStalk.getBoundingClientRect();

        const deltaX = targetRect.left + targetRect.width / 2 - (startRect.left + startRect.width / 2);
        const deltaY = targetRect.top + targetRect.height / 2 - (startRect.top + startRect.height / 2);

        extractStalk.style.transition = 'transform 0.8s ease-out, opacity 0.8s ease-out';
        extractStalk.style.transform = `translate(${deltaX}px, ${deltaY}px) rotate(90deg) scale(0.3)`;
        extractStalk.style.opacity = '0';

        setTimeout(() => {
            extractStalk.remove();
            const idx = allStalks.indexOf(extractStalk);
            if (idx > -1) allStalks.splice(idx, 1);
            const posIdx = stalkPositions.findIndex(p => p.index === parseInt(extractStalk.dataset.index));
            if (posIdx > -1) stalkPositions.splice(posIdx, 1);

            elements.oneUnusedStalk.classList.add('show');

            if (callback) callback();
        }, 800);
    }

    // ==================== 拖拽交互 ====================
    function handleDragStart(e) {
        if (state.isProcessing) return;
        if (stalkPositions.length === 0) return;
        if (elements.stalkBundle.style.pointerEvents === 'none') return;

        state.isDragging = true;
        dragStartX = e.clientX;

        const bundle = elements.stalkBundle;
        bundle.classList.add('dragging');
        elements.splitLine.classList.add('visible');

        updateStalkPositions(currentSplitPoint);

        // 分二阶段：隐藏拖拽提示
        if (elements.dragPrompt) {
            elements.dragPrompt.classList.remove('visible');
        }
    }

    function handleDragMove(e) {
        if (!state.isDragging) return;

        const bundle = elements.stalkBundle;
        const rect = bundle.getBoundingClientRect();

        let splitRatio = (e.clientX - rect.left) / rect.width;

        const minRatio = 1 / stalkPositions.length;
        const maxRatio = (stalkPositions.length - 1) / stalkPositions.length;
        splitRatio = Math.max(minRatio, Math.min(maxRatio, splitRatio));

        currentSplitPoint = splitRatio;
        elements.splitLine.style.left = (splitRatio * 100) + '%';

        updateStalkPositions(splitRatio);
    }

    function handleDragEnd(e) {
        if (!state.isDragging) return;

        state.isDragging = false;
        elements.stalkBundle.classList.remove('dragging');

        const splitIndex = Math.floor(currentSplitPoint * stalkPositions.length);
        state.leftCount = splitIndex;
        state.rightCount = stalkPositions.length - splitIndex;

        elements.splitLine.classList.remove('visible');

        // 分二阶段：每堆至少4根限制
        if (state.yaoIndex === 0 && state.bianIndex === 0 && (state.leftCount < 4 || state.rightCount < 4)) {
            showDragError('每堆至少4根，请重新分堆');
            // 重置蓍草位置（恢复未分堆状态），保持 isProcessing=true 阻塞自动 confirmSplit
            currentSplitPoint = 0.5;
            updateStalkPositions(0.5);
            return;
        }

        confirmSplit();
    }

    // 显示拖拽错误提示（1.5s后自动消失）
    function showDragError(text) {
        const el = elements.dragError;
        el.textContent = text;
        setTimeout(() => { el.classList.add('visible'); }, 50);
        setTimeout(() => {
            el.classList.remove('visible');
            setTimeout(() => { el.textContent = ''; }, 300);
        }, 1500);
    }

    function handleTouchStart(e) {
        e.preventDefault();
        const touch = e.touches[0];
        handleDragStart({ clientX: touch.clientX, clientY: touch.clientY });
    }

    function handleTouchMove(e) {
        e.preventDefault();
        const touch = e.touches[0];
        handleDragMove({ clientX: touch.clientX, clientY: touch.clientY });
    }

    function handleTouchEnd(e) {
        handleDragEnd({});
    }

    function updateStalkPositions(splitRatio) {
        const stalks = elements.stalkBundle.querySelectorAll('.stalk');
        const bundle = elements.stalkBundle;
        const bundleWidth = bundle.offsetWidth || 480;

        if (stalks.length === 0) return;

        const splitIndex = Math.max(1, Math.min(stalkPositions.length - 1, Math.floor(splitRatio * stalkPositions.length)));
        const maxOffset = 120;

        stalks.forEach((stalk, i) => {
            const pos = stalkPositions[i];

            let offsetX = 0;
            if (i < splitIndex) {
                const distance = splitIndex > 0 ? (splitIndex - i) / splitIndex : 0;
                offsetX = -maxOffset * (1 - distance * 0.3);
            } else {
                const rightCount = stalkPositions.length - splitIndex;
                const distance = rightCount > 0 ? (i - splitIndex) / rightCount : 0;
                offsetX = maxOffset * (1 - distance * 0.3);
            }

            stalk.style.transform = `translateX(${offsetX}px) rotate(${pos.rotation}deg)`;
        });
    }

    // ==================== 分堆确认与运算 ====================
    function confirmSplit() {
        state.isProcessing = true;

        updateSplitResultDisplay(state.leftCount, state.rightCount);

        // 记录左/右堆蓍草 DOM 元素
        const allStalksNow = elements.stalkBundle.querySelectorAll('.stalk');
        leftStalks = [];
        rightStalks = [];
        for (let i = 0; i < allStalksNow.length; i++) {
            if (i < state.leftCount) {
                leftStalks.push(allStalksNow[i]);
            } else {
                rightStalks.push(allStalksNow[i]);
            }
        }

        if (state.yaoIndex === 0) {
            // ===== 初爻：分堆完成后进入可视化 ======
            // 清除可能残留的拖拽提示和错误
            if (elements.dragPrompt) elements.dragPrompt.classList.remove('visible');
            if (elements.dragError) elements.dragError.classList.remove('visible');

            setTimeout(() => {
                if (state.bianIndex === 0) {
                    // 第一爻第一变：点击驱动模式
                    // 显示分二文字（渐显），然后等待页面任意位置点击
                    elements.instruction.innerHTML = '「<strong>分而为二以象两</strong>」：将 ' + state.stalkCount + ' 根蓍草随机分为左右两堆，左象天，右象地。';
                    elements.instruction.style.opacity = '0';
                    setTimeout(() => { elements.instruction.style.opacity = '1'; }, 50);
                    showClickPrompt('进行挂一 →', () => {
                        state.isProcessing = false;
                        visualizeFirstChangeRemainder();
                    });
                } else {
                    // 第一爻第二/三变：原有自动模式
                    visualizeFirstChangeRemainder();
                }
            }, 0);
        } else {
            // 第2-6爻：两个框都隐藏
            if (elements.guaYiPanel) elements.guaYiPanel.classList.remove('visible');
            if (elements.guiqiPanel) {
                elements.guiqiPanel.classList.remove('visible');
                elements.guiqiPanel.style.display = 'none';
            }
            executeYaoCalculation();
        }
    }

    function updateSplitResultDisplay(left, right) {
        elements.splitResultDisplay.innerHTML = `左：${left} 根 | 右：${right} 根`;
    }

    // ==================== 初爻余数可视化（重写版）====================
    // 根据变次分流：
    //   bianIndex === 0：第一爻第一变，点击驱动（每步等用户点击）
    //   bianIndex !== 0：第一爻第二/三变，自动流程
    // 完整时间轴（每步都有独立的白话文 + 足够停留时间）：
    //   0.0s  分二完成 → 显示「分而为二以象两」停留 1.5s
    //   1.5s  挂一 0.8s 动画 + 显示「挂一以象三」
    //   3.0s  左堆揲四 4.0s + 显示「揲之以四以象四时」
    //   7.0s  右堆揲四 4.0s + 显示同一段文字的右堆版
    //  11.0s  归奇 0.8s + 显示「归奇于扐以象闰」，停留 1.5s
    //  13.3s  余数浮窗 2.0s
    //  15.3s  进入下一变
        function visualizeFirstChangeRemainder() {
        const leftCount = state.leftCount;
        const rightCount = state.rightCount;

        // ===== 归奇框出现（两模式共用）=====
        if (elements.guaYiPanel) {
            elements.guaYiPanel.classList.add('visible');
        }
        if (elements.guiqiPanel) {
            elements.guiqiPanel.classList.add('visible');
            elements.guiqiPanel.style.display = 'flex';
        }

        // ===== 带渐显的文字切换（两模式共用）=====
        const setInstructionWithFade = (text) => {
            const el = elements.instruction;
            if (el.innerHTML && el.innerHTML.trim().length > 0) {
                el.classList.add('fading');
                setTimeout(() => {
                    el.innerHTML = text;
                    void el.offsetHeight;
                    el.classList.remove('fading');
                }, 300);
            } else {
                el.innerHTML = text;
                el.style.opacity = '0';
                setTimeout(() => { el.style.opacity = '1'; }, 50);
            }
        };

        // ===== 重建左右堆容器（两模式共用）=====
        const { pileLeft, pileRight } = rebuildPiles();
        logFirstChange('分堆完成：左 ' + leftCount + ' 根，右 ' + rightCount + ' 根');

        // =============================================
        // 【分支A】第一爻第一变（bianIndex === 0）：点击驱动
        // =============================================
        if (state.bianIndex === 0) {

            // ---- 步骤2：挂一 ----
            const stepGuaiYi = () => {
                setInstructionWithFade('<strong>挂一以象三</strong>：从右堆取出 1 根蓍草，挂在左手小指之间，象徵人与天地合称三才。');
                logFirstChange('开始：挂一');
                animateGuaiYi(() => {
                    logFirstChange('挂一完成。右堆剩余 = ' + pileRight.querySelectorAll('.stalk').length + ' 根');
                    setInstructionWithFade('<strong>挂一以象三</strong>：已完成！1根蓍草已挂在左手小指，象征人，与天地合称三才。');
                    showClickPrompt('进行揲四（左堆） →', stepLeftSheSi);
                });
            };

            // ---- 步骤3：左堆揲四 ----
            const stepLeftSheSi = () => {
                setInstructionWithFade('<strong>揲之以四以象四时</strong>：将<strong>左堆</strong>的蓍草 4 根一组往外数，象征春、夏，秋、冬四季，余下的根数（1-4）夹在左手无名指间。');
                logFirstChange('开始：左堆揲四');
                animateSheSi('left', () => {
                    logFirstChange('左堆揲四完成');
                    setInstructionWithFade('<strong>左堆揲四完成</strong>：已算出左堆余数，夹在左手无名指间。');
                    showClickPrompt('进行揲四（右堆） →', stepRightSheSi);
                });
            };

            // ---- 步骤4：右堆揲四 ----
            const stepRightSheSi = () => {
                setInstructionWithFade('<strong>揲之以四以象四时</strong>：将<strong>右堆</strong>同样 4 根一组往外数，余下的根数夹在右手中指间。');
                logFirstChange('开始：右堆揲四');
                animateSheSi('right', () => {
                    logFirstChange('右堆揲四完成');
                    setInstructionWithFade('<strong>右堆揲四完成</strong>：已算出右堆余数，夹在右手中指间。');
                    showClickPrompt('进行归奇 →', stepGuiQi);
                });
            };

            // ---- 步骤5：归奇 ----
            const stepGuiQi = () => {
                const leftRemainder = calcRemainderFromPile('left');
                const rightRemainder = calcRemainderFromPile('right');
                const actualDiscard = leftRemainder + rightRemainder + 1;
                const actualRemaining = state.stalkCount - actualDiscard;

                logFirstChange('开始：归奇（左余=' + leftRemainder + '，右余=' + rightRemainder + '）');
                setInstructionWithFade('<strong>归奇于扐以象闰</strong>：把挂一的 1 根加上左右两堆的余数（共 ' + actualDiscard + ' 根）合在一起，放在一旁，象征闰月——这些蓍草不再参与下一变。');

                animateGuiQi(leftRemainder, rightRemainder, state.bianIndex, state.stalkCount, actualRemaining, () => {
                    logFirstChange('归奇完成。剩余 = ' + actualRemaining + ' 根');

                    setInstructionWithFade(
                        '<strong>归奇完成</strong>：共归奇 ' + actualDiscard +
                        ' 根（左' + leftRemainder + ' + 右' + rightRemainder + ' + 挂一1）。' +
                        '剩余蓍草 ' + actualRemaining + ' 根，将进入第二变。'
                    );
                    showClickPrompt('完成第一变 →', () => {
                        // 第一爻不变浮窗，直接进入第二变
                        setInstructionWithFade(
                            '<strong>一变完成</strong>：归奇总数 = ' + actualDiscard +
                            '（左' + leftRemainder + ' + 右' + rightRemainder + ' + 挂一1）' +
                            '。剩余蓍草 = ' + actualRemaining + ' 根，将进入第二变。'
                        );
                        setTimeout(() => {
                            state.stalkCount = actualRemaining;
                            updateUI();

                            if (elements.guaYiPanel) {
                                elements.guaYiPanel.querySelectorAll('.stalk').forEach(s => s.remove());
                                elements.guaYiPanel.classList.remove('visible');
                            }
                            if (elements.guiqiPanel) {
                                elements.guiqiPanel.classList.remove('visible');
                                elements.guiqiPanel.style.display = 'none';
                                if (elements.guiqiStalks) elements.guiqiStalks.innerHTML = '';
                                if (elements.guiqiInfoDiscard) elements.guiqiInfoDiscard.className = 'guiqi-info-row';
                                if (elements.guiqiInfoRemaining) elements.guiqiInfoRemaining.className = 'guiqi-info-row';
                                if (elements.guiqiInfoDiv) elements.guiqiInfoDiv.className = 'guiqi-info-row guiqi-div';
                                if (elements.guiqiInfoYao) elements.guiqiInfoYao.className = 'guiqi-info-row guiqi-yao-value';
                            }

                            cleanupPiles();
                            proceedToNextBian();
                        }, 2000);
                    });
                });
            };

            // 点击驱动：直接进入步骤2挂一（步骤1"分二"已在 confirmSplit 处理）
            stepGuaiYi();
            return;
        }

        // =============================================
        // 【分支B】第一爻第二/三变（bianIndex !== 0）：自动流程
        // =============================================
        setTimeout(() => {
            // ===== 阶段 2：挂一（1.5s 动画 + 到达后停留 2.0s）=====
            setInstructionWithFade('<strong>挂一以象三</strong>：从右堆取出 1 根蓍草，挂在左手小指之间，象徵人与天地合称三才。');
            logFirstChange('开始：挂一');
            animateGuaiYi(() => {
                logFirstChange('挂一完成。右堆剩余 = ' + pileRight.querySelectorAll('.stalk').length + ' 根');
            });

            // 分堆后 2.8s 进入挂一（原 3.5s，缩短约 20%）
            setTimeout(() => {
                // ===== 阶段 3：左堆揲四 =====
                setInstructionWithFade('<strong>揲之以四以象四时</strong>：将<strong>左堆</strong>的蓍草 4 根一组往外数，象征春、夏，秋、冬四季，余下的根数（1-4）夹在左手无名指间。');
                logFirstChange('开始：左堆揲四');
                animateSheSi('left', () => {
                    // ===== 阶段 4：右堆揲四 =====
                    setInstructionWithFade('<strong>揲之以四以象四时</strong>：将<strong>右堆</strong>同样 4 根一组往外数，余下的根数夹在右手中指间。');
                    logFirstChange('开始：右堆揲四');
                    animateSheSi('right', () => {
                        // ===== 阶段 5：归奇 =====
                        const leftRemainder = calcRemainderFromPile('left');
                        const rightRemainder = calcRemainderFromPile('right');
                        logFirstChange('开始：归奇（左余=' + leftRemainder + '，右余=' + rightRemainder + '）');

                        const actualDiscard = leftRemainder + rightRemainder + 1;
                        const actualRemaining = state.stalkCount - actualDiscard;

                        setInstructionWithFade('<strong>归奇于扐以象闰</strong>：把挂一的 1 根加上左右两堆的余数（共 ' + actualDiscard + ' 根）合在一起，放在一旁，象征闰月——这些蓍草不再参与下一变。');

                        animateGuiQi(leftRemainder, rightRemainder, state.bianIndex, state.stalkCount, actualRemaining, () => {
                            logFirstChange('归奇完成。剩余 = ' + actualRemaining + ' 根');

                            // ===== 阶段 6：余数浮窗（仅非初爻时显示）=====
                            if (state.yaoIndex > 0) {
                                showRemainderPopup(leftRemainder, rightRemainder, actualDiscard, actualRemaining);
                            }
                            const nextBianNum = state.bianIndex + 2;
                            setInstructionWithFade(
                                '<strong>一变完成</strong>：归奇总数 = ' + actualDiscard +
                                '（左' + leftRemainder + ' + 右' + rightRemainder + ' + 挂一1）' +
                                '。剩余蓍草 = ' + actualRemaining + ' 根，将进入第 ' + nextBianNum + ' 变。'
                            );

                            // ===== 阶段 7：进入下一变（停留 1.6s，原 2.0s，缩短 20%）=====
                            setTimeout(() => {
                                elements.remainderPopup.classList.remove('visible');
                                state.stalkCount = actualRemaining;
                                updateUI();

                                if (elements.guaYiPanel) {
                                    elements.guaYiPanel.querySelectorAll('.stalk').forEach(s => s.remove());
                                    elements.guaYiPanel.classList.remove('visible');
                                }
                                if (elements.guiqiPanel) {
                                    elements.guiqiPanel.classList.remove('visible');
                                    elements.guiqiPanel.style.display = 'none';
                                    if (elements.guiqiStalks) elements.guiqiStalks.innerHTML = '';
                                    if (elements.guiqiInfoDiscard) elements.guiqiInfoDiscard.className = 'guiqi-info-row';
                                    if (elements.guiqiInfoRemaining) elements.guiqiInfoRemaining.className = 'guiqi-info-row';
                                    if (elements.guiqiInfoDiv) elements.guiqiInfoDiv.className = 'guiqi-info-row guiqi-div';
                                    if (elements.guiqiInfoYao) elements.guiqiInfoYao.className = 'guiqi-info-row guiqi-yao-value';
                                }

                                cleanupPiles();
                                proceedToNextBian();
                            }, 1600);  // 原 2000ms，缩短约 20%
                        });
                    });
                }, 4000);
            }, 2800);  // 原 3500ms，缩短约 20%（4000ms*0.8=3200）
        }, 0);
    }


    function calcRemainderFromPile(side) {
        const pile = elements.stalkBundle.querySelector(side === 'left' ? '.pile-left' : '.pile-right');
        if (!pile) return 1;
        const count = pile.querySelectorAll('.stalk').length;
        const r = count % 4;
        return r === 0 ? 4 : r;
    }

    // 第一爻揲四流程的轻量日志（不依赖 UI，主要用于调试）
    function logFirstChange(msg) {
        if (typeof console !== 'undefined' && console.log) {
            console.log('[揲四] ' + msg);
        }
    }

    // ===== 阶段 1：分二后重构 DOM =====
    // 把 stalkBundle 里现有的蓍草 DOM 元素按 leftStalks/rightStalks 拆分，
    // 移入两个子容器 (.pile-left / .pile-right)，用 flex 布局自动贴边
    function rebuildPiles() {
        const bundle = elements.stalkBundle;
        bundle.classList.add('splitting');

        // 移除已存在的旧容器
        const oldLeft = bundle.querySelector('.pile-left');
        const oldRight = bundle.querySelector('.pile-right');
        if (oldLeft) oldLeft.remove();
        if (oldRight) oldRight.remove();
        const oldLabel = bundle.querySelector('.she-si-label');
        if (oldLabel) oldLabel.remove();

        // 创建两个子容器
        const pileLeft = document.createElement('div');
        pileLeft.className = 'pile-left';
        const pileRight = document.createElement('div');
        pileRight.className = 'pile-right';

        // 强制浏览器先 reflow（margin 过渡在初始位置生效）
        // 不然从 absolute → relative flex 容器时，初始位置不参与过渡
        bundle.appendChild(pileLeft);
        bundle.appendChild(pileRight);

        // 移动 DOM 元素：彻底清除残留 inline 样式 + 重新赋予微小倾斜
        // （之前分堆用了 position:absolute + transform:rotate() + bottom，
        //  移入 flex 容器后这些 inline 样式仍会影响布局，需要重新设 transform 保持自然倾斜）
        const cleanStalk = (s) => {
            s.classList.remove('forth-grouped', 'remainder');
            s.style.position = '';
            s.style.top = '';
            s.style.left = '';
            s.style.right = '';
            s.style.bottom = '';
            s.style.margin = '';
            // 保留微小随机倾斜 (-1.5deg ~ +1.5deg)，看起来自然但不杂乱
            // 注意：揲四分组时只调 margin，不要覆盖 transform
            s.style.transform = 'rotate(' + ((Math.random() * 3 - 1.5)).toFixed(1) + 'deg)';
        };
        leftStalks.forEach(s => {
            cleanStalk(s);
            pileLeft.appendChild(s);
        });
        rightStalks.forEach(s => {
            cleanStalk(s);
            pileRight.appendChild(s);
        });

        // 触发 reflow，让新位置的初始样式生效
        // eslint-disable-next-line no-unused-expressions
        pileLeft.offsetHeight;

        // 返回左右堆 DOM 引用给外层使用
        return { pileLeft, pileRight };
    }

    // ===== 清理：移除 pile 容器，恢复 stalkBundle 干净状态 =====
    function cleanupPiles() {
        const bundle = elements.stalkBundle;
        const oldLeft = bundle.querySelector('.pile-left');
        const oldRight = bundle.querySelector('.pile-right');
        if (oldLeft) oldLeft.remove();
        if (oldRight) oldRight.remove();
        const oldLabel = bundle.querySelector('.she-si-label');
        if (oldLabel) oldLabel.remove();
        bundle.classList.remove('splitting');
    }

    // ===== 阶段 2：挂一 =====
    // 从右堆取出最后一根蓍草，FLIP 平移到挂一框（1.5秒动画 + 2.5秒停留 = 4.0秒）
    // 蓍草到达挂一框后停留 2.5s 才进入左堆揲四
    function animateGuaiYi(callback) {
        const bundle = elements.stalkBundle;
        const pileRight = bundle.querySelector('.pile-right');
        if (!pileRight) {
            setTimeout(callback, 4000);
            return;
        }

        const rightChildren = pileRight.querySelectorAll('.stalk');
        if (rightChildren.length === 0) {
            setTimeout(callback, 4000);
            return;
        }

        // 取右堆最后一根
        const lastStalk = rightChildren[rightChildren.length - 1];

        // FLIP 记录：平移前的视口位置
        const startRect = lastStalk.getBoundingClientRect();

        // 把蓍草移到挂一框 DOM
        elements.guaYiPanel.appendChild(lastStalk);

        // 清除堆布局样式，准备在挂一框内自由定位
        lastStalk.style.position = 'relative';
        lastStalk.style.margin = '0';
        lastStalk.style.left = 'auto';
        lastStalk.style.top = 'auto';
        lastStalk.style.right = 'auto';
        lastStalk.style.bottom = 'auto';

        // 触发 reflow，得到蓍草移入挂一框后的实际位置
        void lastStalk.offsetHeight;
        const endRect = lastStalk.getBoundingClientRect();

        // FLIP：计算从原位置到新位置的偏移量
        const dx = startRect.left - endRect.left;
        const dy = startRect.top - endRect.top;

        // 先用 transform 把蓍草"放回"原位置
        lastStalk.style.transition = 'none';
        lastStalk.style.transform = `translate(${dx}px, ${dy}px)`;
        void lastStalk.offsetHeight;

        // 正式 FLIP 动画：蓍草从原位飞入挂一框（1.5s ease-in-out）
        lastStalk.style.transition = 'transform 1.5s ease-in-out';
        lastStalk.style.transform = 'translate(0, 0)';

        // 1.5s 动画 + 2.5s 停留 = 4.0s 后调 callback
        setTimeout(() => {
            lastStalk.style.transition = '';
            lastStalk.style.transform = '';
            callback();
        }, 4000);
    }

    // ===== 阶段 3：揲四（动画分组 + 余数变黄）=====
    // side: 'left' | 'right'
    // remainder: 该堆的余数（1, 2, 3, 4）
    // 总时长 3.2s：分组(0.8s) → 变黄(0.6s) → 停留(1.2s) → 复原(0.6s)
    function animateSheSi(side, callback) {
        // ===== 关键：函数内部自算余数，不接收外部 remainder 参数（彻底防 undefined）=====
        const pile = document.querySelector(side === 'left' ? '.pile-left' : '.pile-right');
        if (!pile) {
            if (typeof console !== 'undefined') console.warn('[animateSheSi] 找不到 .pile-' + side);
            setTimeout(callback, 0);
            return;
        }

        const stalks = pile.querySelectorAll('.stalk');
        if (stalks.length === 0) {
            if (typeof console !== 'undefined') console.warn('[animateSheSi] ' + side + ' 堆为空');
            setTimeout(callback, 0);
            return;
        }

        // 自算余数：count % 4 === 0 ? 4 : count % 4
        const count = stalks.length;
        const remainder = count % 4 === 0 ? 4 : count % 4;
        const total = count;
        const remainderIdxStart = total - remainder;

        // 调试：确认计算正确
        if (typeof console !== 'undefined') {
            console.log('[animateSheSi]', side, 'count=' + count, 'remainder=' + remainder);
        }

        // 显示揲四文字标签（用内部 remainder）
        const bundle = elements.stalkBundle;
        ensureSheSiLabel(bundle);
        const labelText = (side === 'left' ? '左堆揲四，' : '右堆揲四，') + total + '根 → 余' + remainder + '根';
        updateSheSiLabel(bundle, labelText);
        showSheSiLabel(bundle);

        // 遍历设 margin：每 4 根一组，最后一根组间距 8px（CSS）；余数根添加 .remainder（变黄）
        stalks.forEach((stalk, idx) => {
            if (idx % 4 === 3 && idx !== total - 1) {
                stalk.classList.add('forth-grouped');
            } else {
                stalk.classList.remove('forth-grouped');
            }
            if (idx >= remainderIdxStart) {
                stalk.classList.add('remainder');
            } else {
                stalk.classList.remove('remainder');
            }
        });

        // 4.0s 时间轴：
        //   0.0s 分组启动 + 余数变黄同时开始
        //   0.8s 分组完成（margin 0.8s 过渡）
        //   1.4s 变黄完成
        //   2.6s 停留展示 0.8s（让用户看清 4 根一组和余数）
        //   3.4s 复原（撤 .forth-grouped，不撤 .remainder 黄色留给归奇）
        //   4.0s 调 callback
        setTimeout(() => {
            // 复原：只撤分组样式，保留 .remainder 给归奇动画用
            stalks.forEach(stalk => {
                stalk.classList.remove('forth-grouped');
            });
            setTimeout(callback, 600);
        }, 3400);
    }

    // ===== 阶段 4：归奇 =====
    // 完整时间轴（步骤顺序执行）：
    //   步骤 A（0.0s）  显示归奇框；左右堆金色余数蓍草逐根 FLIP 平移进入（1.2s ease-in-out）
    //   步骤 B（1.2s）  挂一框那 1 根蓍草再 FLIP 平移到归奇框（0.8s）
    //   步骤 C（2.0s）  全部蓍草到位，调用 callback（显示计算信息 + 一变完成文字）
    // 参数说明：
    //   leftRemainder / rightRemainder：揲四余数
    //   bianIndex：当前变次（0/1/2）
    //   prevRemaining：本变开始前的蓍草数（如第一变开始=49）
    //   remaining：本变结束后的蓍草数（= prevRemaining - totalDiscard）
    // .remainder 黄色背景全程保持，不消隐
    function animateGuiQi(leftRemainder, rightRemainder, bianIndex, prevRemaining, remaining, callback) {
        const bundle = elements.stalkBundle;
        const pileLeft = bundle.querySelector('.pile-left');
        const pileRight = bundle.querySelector('.pile-right');

        // ===== 步骤 A：显示归奇框，金色余数蓍草逐根 FLIP 平移进入（1.2s）=====
        if (elements.guiqiPanel) {
            elements.guiqiPanel.classList.add('visible');
            elements.guiqiPanel.style.display = 'flex';
        }
        const guiqiStalks = elements.guiqiStalks;

        // 收集左右堆的余数蓍草（不含挂一框那根，挂一框单独处理）
        const remainderStalks = [];
        if (pileLeft) {
            const leftChildren = pileLeft.querySelectorAll('.stalk');
            const startLeft = leftChildren.length - leftRemainder;
            for (let i = startLeft; i < leftChildren.length; i++) {
                remainderStalks.push(leftChildren[i]);
            }
        }
        if (pileRight) {
            const rightChildren = pileRight.querySelectorAll('.stalk');
            const startRight = rightChildren.length - rightRemainder;
            for (let i = startRight; i < rightChildren.length; i++) {
                remainderStalks.push(rightChildren[i]);
            }
        }

        // 逐根 FLIP：余数蓍草 → 归奇框
        remainderStalks.forEach(stalk => {
            if (!guiqiStalks) return;
            // 已在框内则跳过
            if (stalk.parentNode === guiqiStalks) return;

            // ① 记录原位置
            const startRect = stalk.getBoundingClientRect();

            // ② 移动到归奇框 DOM
            guiqiStalks.appendChild(stalk);

            // ③ 清除堆布局样式，准备自由定位
            stalk.style.position = 'relative';
            stalk.style.margin = '0 1px 0 0';
            stalk.style.left = 'auto';
            stalk.style.top = 'auto';
            stalk.style.right = 'auto';
            stalk.style.bottom = 'auto';
            stalk.classList.remove('forth-grouped');

            // ④ 触发 reflow，得到归奇框内新位置
            void stalk.offsetHeight;
            const endRect = stalk.getBoundingClientRect();

            // ⑤ FLIP：先 transform 回到原位置
            const dx = startRect.left - endRect.left;
            const dy = startRect.top - endRect.top;
            stalk.style.transition = 'none';
            stalk.style.transform = `translate(${dx}px, ${dy}px)`;
            void stalk.offsetHeight;

            // ⑥ 正式动画：蓍草从原位飞入归奇框（1.2s ease-in-out）
            stalk.style.transition = 'transform 1.2s ease-in-out';
            stalk.style.transform = 'translate(0, 0)';
        });

        // 等待 1.2s（余数蓍草平移完成）
        setTimeout(() => {
            // 清除余数蓍草的 inline transform
            remainderStalks.forEach(stalk => {
                stalk.style.transition = '';
                stalk.style.transform = '';
            });

            // ===== 步骤 B：挂一框那 1 根蓍草 FLIP 平移到归奇框（0.8s）=====
            const guaYiPanel = elements.guaYiPanel;
            const guaYiStalkIn = guaYiPanel ? guaYiPanel.querySelector('.stalk') : null;
            if (guaYiStalkIn) {
                // ① 记录原位置
                const startRect = guaYiStalkIn.getBoundingClientRect();

                // ② 移动到归奇框 DOM
                if (guiqiStalks) guiqiStalks.appendChild(guaYiStalkIn);

                // ③ 清除堆布局样式
                guaYiStalkIn.style.position = 'relative';
                guaYiStalkIn.style.margin = '0 1px 0 0';
                guaYiStalkIn.style.left = 'auto';
                guaYiStalkIn.style.top = 'auto';
                guaYiStalkIn.style.right = 'auto';
                guaYiStalkIn.style.bottom = 'auto';

                // ④ 触发 reflow，得到归奇框内新位置
                void guaYiStalkIn.offsetHeight;
                const endRect = guaYiStalkIn.getBoundingClientRect();

                // ⑤ FLIP：先 transform 回到原位置
                const dx = startRect.left - endRect.left;
                const dy = startRect.top - endRect.top;
                guaYiStalkIn.style.transition = 'none';
                guaYiStalkIn.style.transform = `translate(${dx}px, ${dy}px)`;
                void guaYiStalkIn.offsetHeight;

                // ⑥ 正式动画：蓍草从原位飞入归奇框（0.8s ease-in-out）
                guaYiStalkIn.style.transition = 'transform 0.8s ease-in-out';
                guaYiStalkIn.style.transform = 'translate(0, 0)';
            }

            // 等待 0.8s（挂一蓍草平移完成）后显示计算信息
            setTimeout(() => {
                if (guaYiStalkIn) {
                    guaYiStalkIn.style.transition = '';
                    guaYiStalkIn.style.transform = '';
                }
                showGuiQiInfo(leftRemainder, rightRemainder, bianIndex, prevRemaining, remaining, callback);
            }, 800);
        }, 1200);
    }

    // 显示归奇框内的计算信息行（渐变出现）
    function showGuiQiInfo(leftRemainder, rightRemainder, bianIndex, prevRemaining, remaining, callback) {
        const discard = leftRemainder + rightRemainder + 1;  // 本次归奇总数
        const infoDiscard = elements.guiqiInfoDiscard;
        const infoRemaining = elements.guiqiInfoRemaining;
        const infoDiv = elements.guiqiInfoDiv;
        const infoYao = elements.guiqiInfoYao;

        // 重置所有 info 行（避免前一变残留）
        infoDiscard.className = 'guiqi-info-row';
        infoRemaining.className = 'guiqi-info-row';
        infoDiv.className = 'guiqi-info-row guiqi-div';
        infoYao.className = 'guiqi-info-row guiqi-yao-value';

        // 上行：本次归奇
        infoDiscard.textContent = '归奇 ' + discard + ' 根';
        infoDiscard.className = 'guiqi-info-row discard';

        // 中行：累计剩余
        infoRemaining.textContent = '剩 ' + remaining + ' 根';
        infoRemaining.className = 'guiqi-info-row remaining';

        // 渐变出现（上行50ms，中行300ms）
        setTimeout(() => { infoDiscard.classList.add('visible'); }, 50);
        setTimeout(() => { infoRemaining.classList.add('visible'); }, 300);

        // 第三变：加运算过程 + 最终爻值
        if (bianIndex === 2) {
            const yaoValue = Math.floor(remaining / 4);

            // 运算过程行：Y ÷ 4 = Z（500ms 后渐显）
            infoDiv.textContent = remaining + ' ÷ 4 = ' + yaoValue;
            setTimeout(() => { infoDiv.classList.add('visible'); }, 500);

            // 最终爻值（1300ms 后渐显）
            let yaoText = '';
            let yaoClass = '';
            if (yaoValue === 9) {
                yaoText = '老阳（9）动爻';
                yaoClass = 'guiqi-info-row guiqi-yao-value yang-move';
            } else if (yaoValue === 8) {
                yaoText = '少阴（8）静爻';
                yaoClass = 'guiqi-info-row guiqi-yao-value yin-static';
            } else if (yaoValue === 7) {
                yaoText = '少阳（7）静爻';
                yaoClass = 'guiqi-info-row guiqi-yao-value yang-static';
            } else if (yaoValue === 6) {
                yaoText = '老阴（6）动爻';
                yaoClass = 'guiqi-info-row guiqi-yao-value yin-move';
            }
            infoYao.textContent = yaoText;
            infoYao.className = yaoClass;
            setTimeout(() => { infoYao.classList.add('visible'); }, 1300);

            // 第三变停留 3.0s 后调 callback
            setTimeout(callback, 3000);
        } else {
            // 普通变（1-2变）停留 2.5s 后调 callback
            setTimeout(callback, 2500);
        }
    }

    // ===== 揲四文字标签工具函数 =====
    function ensureSheSiLabel(bundle) {
        let label = bundle.querySelector('.she-si-label');
        if (!label) {
            label = document.createElement('div');
            label.className = 'she-si-label';
            bundle.appendChild(label);
        }
        return label;
    }
    function updateSheSiLabel(bundle, text) {
        const label = ensureSheSiLabel(bundle);
        label.textContent = text;
    }
    function showSheSiLabel(bundle) {
        const label = ensureSheSiLabel(bundle);
        // 触发 reflow 再加 class，强制过渡
        // eslint-disable-next-line no-unused-expressions
        label.offsetHeight;
        label.classList.add('show');
    }
    function hideSheSiLabel(bundle) {
        const label = bundle.querySelector('.she-si-label');
        if (label) label.classList.remove('show');
    }

    // 蓍草归位到分堆后的初始位置（左堆贴左，右堆贴右）
    function animatePilesReturn(callback) {
        const bundle = elements.stalkBundle;
        const allStalksNow = bundle.querySelectorAll('.stalk');
        const containerWidth = bundle.offsetWidth || 480;
        const splitIndex = state.leftCount;
        const leftCount = splitIndex;
        const rightCount = allStalksNow.length - splitIndex;

        if (allStalksNow.length === 0) return;

        // 获取实际蓍草尺寸
        const stalkWidth = allStalksNow[0].offsetWidth || 3;
        const innerGap = 1; // 紧密排列时的间距

        // 计算左堆紧密排列的宽度
        const leftTotalWidth = leftCount * stalkWidth + (leftCount - 1) * innerGap;
        // 计算右堆紧密排列的宽度
        const rightTotalWidth = rightCount * stalkWidth + (rightCount - 1) * innerGap;

        // 左堆：从容器左内边缘开始
        // 右堆：从容器右内边缘向左排
        let leftIdx = 0;
        let rightIdx = leftCount;

        allStalksNow.forEach((stalk, i) => {
            const pos = stalkPositions[i];
            const rot = pos ? pos.rotation : 0;
            let offsetX = 0;

            if (i < splitIndex) {
                // 左堆：从左边缘开始，每根依次向右排列
                offsetX = i * (stalkWidth + innerGap);
            } else {
                // 右堆：从右边缘向左排
                // 右堆第一根的位置 = 容器宽度 - 右堆总宽度
                // 右堆第n根的位置 = 右堆起始位置 + (n-1) * (stalkWidth + innerGap)
                const rightStartX = containerWidth - rightTotalWidth;
                offsetX = rightStartX + (i - splitIndex) * (stalkWidth + innerGap);
            }

            stalk.style.transition = 'transform 0.5s ease-out';
            stalk.style.transform = `translateX(${offsetX}px) rotate(${rot}deg)`;
        });

        if (callback) setTimeout(callback, 500);
    }

    // 间距扩展：左右堆分开，间距约占容器50%
    function animateSpreadPiles() {
        const bundle = elements.stalkBundle;
        const allStalksNow = bundle.querySelectorAll('.stalk');
        const containerWidth = bundle.offsetWidth || 480;
        const splitIndex = state.leftCount;
        const leftCount = splitIndex;
        const rightCount = allStalksNow.length - splitIndex;

        if (allStalksNow.length === 0) return;

        const stalkWidth = allStalksNow[0].offsetWidth || 3;
        const innerGap = 1;
        const marginGap = 20; // 中间留白间距

        // 左堆宽度
        const leftTotalWidth = leftCount * stalkWidth + (leftCount - 1) * innerGap;
        // 右堆宽度
        const rightTotalWidth = rightCount * stalkWidth + (rightCount - 1) * innerGap;

        // 左堆：紧贴左边缘
        const leftStartX = 0;
        // 右堆：紧贴右边缘
        const rightStartX = containerWidth - rightTotalWidth;

        allStalksNow.forEach((stalk, i) => {
            const pos = stalkPositions[i];
            const rot = pos ? pos.rotation : 0;
            let offsetX = 0;

            if (i < splitIndex) {
                // 左堆：从左边缘开始
                offsetX = leftStartX + i * (stalkWidth + innerGap);
            } else {
                // 右堆：从右边缘向左排
                offsetX = rightStartX + (i - splitIndex) * (stalkWidth + innerGap);
            }

            stalk.style.transition = 'transform 0.5s ease-out';
            stalk.style.transform = `translateX(${offsetX}px) rotate(${rot}deg)`;
        });
    }

    // 两堆合拢：恢复分堆后的初始中间位置
    function animatePilesGather() {
        const bundle = elements.stalkBundle;
        const allStalksNow = bundle.querySelectorAll('.stalk');
        const containerWidth = bundle.offsetWidth || 480;
        const splitIndex = state.leftCount;
        const leftCount = splitIndex;
        const rightCount = allStalksNow.length - splitIndex;

        if (allStalksNow.length === 0) return;

        const stalkWidth = allStalksNow[0].offsetWidth || 3;
        const innerGap = 1;
        const marginGap = 20; // 中间留白

        // 左堆宽度
        const leftTotalWidth = leftCount * stalkWidth + (leftCount - 1) * innerGap;
        // 右堆宽度
        const rightTotalWidth = rightCount * stalkWidth + (rightCount - 1) * innerGap;

        // 计算左右堆起始位置，使它们之间有marginGap间距
        // 左堆从左边缘开始，右堆在左堆之后留marginGap
        const leftStartX = 0;
        const rightStartX = leftStartX + leftTotalWidth + marginGap;

        allStalksNow.forEach((stalk, i) => {
            const pos = stalkPositions[i];
            const rot = pos ? pos.rotation : 0;
            let offsetX = 0;

            if (i < splitIndex) {
                offsetX = leftStartX + i * (stalkWidth + innerGap);
            } else {
                offsetX = rightStartX + (i - splitIndex) * (stalkWidth + innerGap);
            }

            stalk.style.transition = 'transform 0.5s ease-out';
            stalk.style.transform = `translateX(${offsetX}px) rotate(${rot}deg)`;
        });
    }

    // 挂一：从右堆移除最后一根，动画移到挂一框（过渡1.0秒）
    function animateGuaYi(rightStalksCopy) {
        if (!rightStalksCopy || rightStalksCopy.length === 0) {
            // 没有可取蓍草时，仅显示挂一框
            if (elements.guaYiPanel) {
                elements.guaYiPanel.classList.add('visible');
            }
            return;
        }

        const lastStalk = rightStalksCopy[rightStalksCopy.length - 1];

        // 计算目标位置：挂一框中央
        const startRect = lastStalk.getBoundingClientRect();
        const guaYiPanel = elements.guaYiPanel;
        guaYiPanel.classList.add('visible');
        const targetRect = guaYiPanel.getBoundingClientRect();
        const targetCenterX = targetRect.left + targetRect.width / 2;
        const targetCenterY = targetRect.top + targetRect.height / 2;
        const startCenterX = startRect.left + startRect.width / 2;
        const startCenterY = startRect.top + startRect.height / 2;

        const deltaX = targetCenterX - startCenterX;
        const deltaY = targetCenterY - startCenterY;

        lastStalk.classList.add('grouped');
        lastStalk.style.transition = 'transform 1.0s ease-in-out';
        lastStalk.style.transform = `translate(${deltaX}px, ${deltaY}px)`;

        setTimeout(() => {
            // 把蓍草移到挂一框内（直接保留，不 remove）
            if (guaYiPanel) {
                guaYiPanel.appendChild(lastStalk);
                lastStalk.style.position = 'relative';
                lastStalk.style.margin = '0';
                lastStalk.style.left = 'auto';
                lastStalk.style.top = 'auto';
                lastStalk.style.right = 'auto';
                lastStalk.style.bottom = 'auto';
                lastStalk.style.transition = '';
                lastStalk.style.transform = '';
            }

            const idx = allStalks.indexOf(lastStalk);
            if (idx > -1) allStalks.splice(idx, 1);
            const posIdx = rightStalks.indexOf(lastStalk);
            if (posIdx > -1) rightStalks.splice(posIdx, 1);
        }, 1000);
    }

    // 揲四分组：左堆/右堆按4根分组，余数蓍草变黄
    // 关键约束：
    // 1. 左堆从容器最左边开始排列，左边缘贴容器左边缘
    // 2. 右堆从容器内右边缘向左排列，右边缘贴容器右边缘
    // 3. 组间距动态计算：默认8px，数量>30时缩小到4px
    // 4. 余数是最右边那组（最后一组）
    function animateSheSiGrouping(side, stalks, count, remainder) {
        if (!stalks || stalks.length === 0) return;

        const isLeft = (side === 'left');
        const bundle = elements.stalkBundle;
        const containerWidth = bundle.offsetWidth || 480;

        // 获取实际尺寸
        const stalkWidth = stalks[0].offsetWidth || 3;
        const innerGap = 2; // 组内每根间距

        // 计算分组
        const totalGroups = Math.ceil(count / 4);
        const lastGroupSize = (count % 4 === 0) ? 4 : (count % 4);

        // 动态组间距：默认8px，数量>30时缩小到4px
        let groupGap = (count > 30) ? 4 : 8;

        // 计算每组宽度（4根+3个间距，或余数根+余数间距）
        const getGroupWidth = (size) => size > 0 ? size * stalkWidth + (size - 1) * innerGap : 0;

        // 计算分组后总宽度
        let totalGroupedWidth = 0;
        for (let g = 0; g < totalGroups; g++) {
            const gSize = (g === totalGroups - 1) ? lastGroupSize : 4;
            totalGroupedWidth += getGroupWidth(gSize);
            if (g < totalGroups - 1) totalGroupedWidth += groupGap;
        }

        // 检查是否溢出，如果溢出则缩小组间距
        if (totalGroupedWidth > containerWidth - 4) {
            groupGap = 4;
            totalGroupedWidth = 0;
            for (let g = 0; g < totalGroups; g++) {
                const gSize = (g === totalGroups - 1) ? lastGroupSize : 4;
                totalGroupedWidth += getGroupWidth(gSize);
                if (g < totalGroups - 1) totalGroupedWidth += groupGap;
            }
        }

        // 立即显示文字
        showSheSiLabelLegacy(side, remainder);

        // 为每根蓍草计算位置
        stalks.forEach((stalk, i) => {
            stalk.classList.add('grouped');

            // 确定组索引和组内位置
            const groupIndex = Math.floor(i / 4);
            const posInGroup = i % 4;
            const isLastGroup = (groupIndex === totalGroups - 1);

            let stalkX;

            if (isLeft) {
                // 左堆：从左到右依次排列
                // 计算前面所有组的宽度
                let prevGroupsWidth = 0;
                for (let g = 0; g < groupIndex; g++) {
                    const gSize = (g === totalGroups - 1) ? lastGroupSize : 4;
                    prevGroupsWidth += getGroupWidth(gSize) + groupGap;
                }
                stalkX = prevGroupsWidth + posInGroup * (stalkWidth + innerGap);
            } else {
                // 右堆：最后一组在右边缘，向左排列
                // 计算从右边缘到该蓍草的距离
                let fromRight = 0;
                // 加上前面所有组的宽度和间距
                for (let g = totalGroups - 1; g > groupIndex; g--) {
                    const gSize = (g === totalGroups - 1) ? lastGroupSize : 4;
                    fromRight += gSize * stalkWidth + (gSize - 1) * innerGap;
                    fromRight += groupGap;
                }
                // 加上当前组内该蓍草之前的所有蓍草宽度
                fromRight += posInGroup * (stalkWidth + innerGap);
                // 加上当前蓍草本身
                fromRight += stalkWidth;

                stalkX = containerWidth - fromRight;
            }

            stalk.style.transition = 'transform 1.0s ease-out';
            stalk.style.transform = `translateX(${stalkX}px) rotate(0deg)`;

            // 余数蓍草变黄（最后一组的余数根）
            const isRemainderStalk = isLastGroup && posInGroup < lastGroupSize;
            if (isRemainderStalk) {
                setTimeout(() => {
                    stalk.classList.add('remainder');
                }, 1000);
            }
        });

        // 设置自动复原定时器（总时长3.6秒）
        setTimeout(() => {
            animateSheSiClose(side, stalks, count);
        }, 3600);
    }

    // 显示揲四标签
    function showSheSiLabelLegacy(side, remainder) {
        const bundle = elements.stalkBundle;
        const existingLabel = bundle.querySelector('.she-si-label');
        if (existingLabel) existingLabel.remove();

        const label = document.createElement('div');
        label.className = 'she-si-label';
        label.style.cssText = 'position:absolute;bottom:-25px;left:50%;transform:translateX(-50%);font-size:0.8rem;color:var(--color-copper,#d4a574);font-family:var(--font-serif);white-space:nowrap;opacity:0;transition:opacity 0.3s ease;';
        label.textContent = (side === 'left' ? '左' : '右') + '堆揲四，余' + remainder + '根';
        bundle.appendChild(label);

        setTimeout(() => { label.style.opacity = '1'; }, 100);
    }

    // 揲四复原：取消分组，恢复紧密排列，余数蓍草恢复绿色（0.8秒过渡）
    // 复原要求：
    // 1. 左堆所有蓍草紧密排列，左边缘贴容器左边缘
    // 2. 右堆所有蓍草紧密排列，右边缘贴容器右边缘
    function animateSheSiClose(side, stalks, count) {
        if (!stalks || stalks.length === 0) return;

        const isLeft = (side === 'left');
        const bundle = elements.stalkBundle;
        const containerWidth = bundle.offsetWidth || 480;

        // 获取实际尺寸
        const stalkWidth = stalks[0].offsetWidth || 3;
        const innerGap = 1; // 紧密排列间距

        // 计算紧密排列的总宽度
        const totalWidth = count * stalkWidth + (count - 1) * innerGap;

        stalks.forEach((stalk, i) => {
            stalk.classList.remove('grouped', 'remainder');
            const pos = stalkPositions[isLeft ? i : state.leftCount + i];
            const rot = pos ? pos.rotation : 0;

            let offsetX;
            if (isLeft) {
                // 左堆：从容器左边缘开始，每根依次向右排列
                offsetX = i * (stalkWidth + innerGap);
            } else {
                // 右堆：从容器右边缘向左排
                // 右堆起始位置 = 容器宽度 - 总宽度
                const rightStartX = containerWidth - totalWidth;
                offsetX = rightStartX + i * (stalkWidth + innerGap);
            }

            stalk.style.transition = 'transform 0.8s ease-out, background 0.5s ease, box-shadow 0.5s ease';
            stalk.style.transform = `translateX(${offsetX}px) rotate(${rot}deg)`;
            stalk.style.background = '';
            stalk.style.boxShadow = '';
        });

        // 清除标签
        const label = bundle.querySelector('.she-si-label');
        if (label) {
            label.style.opacity = '0';
            setTimeout(() => label.remove(), 300);
        }
    }

    // 清除分组样式（用于进入下一变时）
    function clearSheSiGrouping(stalks) {
        if (!stalks) return;
        stalks.forEach((stalk, i) => {
            stalk.classList.remove('grouped', 'remainder');
            stalk.style.background = '';
            stalk.style.boxShadow = '';
            stalk.style.transition = 'none';
            // 恢复原始位置和旋转
            stalk.style.transform = `translateX(0px) rotate(0deg)`;
            void stalk.offsetWidth;
        });
    }

    // ==================== 原有余数浮窗流程（第二爻到第六爻）====================
    function executeYaoCalculation() {
        const leftRemainder = calculateRemainder(state.leftCount);
        const rightRemainder = calculateRemainder(state.rightCount);
        const guayi = 1;
        const totalDiscard = leftRemainder + rightRemainder + guayi;
        const remaining = state.stalkCount - totalDiscard;

        // 余数浮窗（非初爻时显示）
        if (state.yaoIndex > 0) {
            showRemainderPopup(leftRemainder, rightRemainder, totalDiscard, remaining);
        }

        state.stalkCount = remaining;
        updateUI();

        setTimeout(() => {
            elements.remainderPopup.classList.remove('visible');

            // 清除蓍草准备下一变
            const stalks = elements.stalkBundle.querySelectorAll('.stalk');
            stalks.forEach(s => {
                s.style.transition = 'opacity 0.3s ease';
                s.style.opacity = '0';
            });

            setTimeout(() => {
                stalks.forEach(s => s.remove());
                stalkPositions = [];
                allStalks = [];
                leftStalks = [];
                rightStalks = [];

                proceedToNextBian();
            }, 300);
        }, 1500);
    }

    function calculateRemainder(count) {
        return (count % 4 === 0) ? 4 : (count % 4);
    }

    function showRemainderPopup(leftRem, rightRem, discard, remaining) {
        elements.popupLeftRemainder.textContent = leftRem;
        elements.popupRightRemainder.textContent = rightRem;
        elements.popupDiscard.textContent = discard;
        elements.popupRemaining.textContent = remaining;
        elements.remainderPopup.classList.add('visible');
    }

    // ==================== 流程控制 ====================
    function proceedToNextBian() {
        state.bianIndex++;
        updateUI(); // 立即刷新顶部进度显示

        if (state.bianIndex < 3) {
            state.isProcessing = false;
            // 重新渲染蓍草捆（清空后创建新蓍草）
            renderStalkBundle(state.stalkCount);

            // 根据当前变次显示不同的提示文字
            if (state.bianIndex === 0) {
                // 第1变
                elements.instruction.innerHTML = '请<strong>拖拽分割</strong>蓍草捆，将其分为左右两堆';
            } else {
                // 第2变、第3变
                const changeNum = state.bianIndex + 1;
                elements.instruction.innerHTML = '「<strong>第' + changeNum + '变</strong>」：请再次分堆';
            }

        } else {
            state.bianIndex = 0;
            elements.splitResultDisplay.innerHTML = '';
            // 清空挂一框（guaYiPanel 内的蓍草元素）
            if (elements.guaYiPanel) {
                elements.guaYiPanel.querySelectorAll('.stalk').forEach(s => s.remove());
                elements.guaYiPanel.classList.remove('visible');
            }
            // 隐藏归奇框（第 1 爻已完成动画）
            if (elements.guiqiPanel) {
                elements.guiqiPanel.classList.remove('visible');
                elements.guiqiPanel.style.display = 'none';
                if (elements.guiqiStalks) elements.guiqiStalks.innerHTML = '';
                // 清除归奇框 info 行
                if (elements.guiqiInfoDiscard) elements.guiqiInfoDiscard.className = 'guiqi-info-row';
                if (elements.guiqiInfoRemaining) elements.guiqiInfoRemaining.className = 'guiqi-info-row';
                if (elements.guiqiInfoDiv) elements.guiqiInfoDiv.className = 'guiqi-info-row guiqi-div';
                if (elements.guiqiInfoYao) elements.guiqiInfoYao.className = 'guiqi-info-row guiqi-yao-value';
            }

            // 清除可能残留的揲四标签
            const label = elements.stalkBundle.querySelector('.she-si-label');
            if (label) label.remove();

            completeYao();
        }
    }

    function completeYao() {
        const total = state.stalkCount;
        let yaoValue = 0;
        let isMoving = false;

        switch (total) {
            case 24: yaoValue = 6; isMoving = true; break;
            case 28: yaoValue = 7; isMoving = false; break;
            case 32: yaoValue = 8; isMoving = false; break;
            case 36: yaoValue = 9; isMoving = true; break;
            default:
                const base = Math.round(total / 4);
                if (base >= 6 && base <= 9) {
                    yaoValue = base;
                    isMoving = (base === 6 || base === 9);
                } else {
                    const options = [{v: 7, m: false}, {v: 8, m: false}, {v: 7, m: false}, {v: 8, m: false}];
                    const choice = options[Math.floor(Math.random() * options.length)];
                    yaoValue = choice.v;
                    isMoving = choice.m;
                }
        }

        state.yaoValues.push(yaoValue);
        if (isMoving) {
            state.movingYaoIndices.push(state.yaoIndex);
        }

        showYaoResult(state.yaoIndex, yaoValue, isMoving);

        const yaoName = getYaoName(yaoValue);
        showToast('第' + (state.yaoIndex + 1) + '爻完成：' + yaoName + (isMoving ? '（动）' : ''));

        state.yaoIndex++;
        state.bianIndex = 0;
        state.stalkCount = 49;

        elements.splitResultDisplay.innerHTML = '';
        // 清空挂一框
        if (elements.guaYiPanel) {
            elements.guaYiPanel.querySelectorAll('.stalk').forEach(s => s.remove());
            elements.guaYiPanel.classList.remove('visible');
        }
        // 隐藏归奇框
        if (elements.guiqiPanel) {
            elements.guiqiPanel.classList.remove('visible');
            elements.guiqiPanel.style.display = 'none';
            if (elements.guiqiStalks) elements.guiqiStalks.innerHTML = '';
        }

        updateUI();

        setTimeout(() => {
            if (state.yaoIndex >= 6) {
                completeDivination();
            } else {
                state.isProcessing = false;
                renderStalkBundle(49);
                elements.instruction.innerHTML = '「<strong>第' + (state.yaoIndex + 1) + '爻</strong>」：请分堆进入一变';
            }
        }, 2000);
    }

    function getYaoName(value) {
        switch (value) {
            case 6: return '老阴';
            case 7: return '少阳';
            case 8: return '少阴';
            case 9: return '老阳';
            default: return '未知';
        }
    }

    function showYaoResult(index, value, isMoving) {
        elements.resultDisplay.style.display = 'block';

        const yaoLinesDisplay = elements.yaoLinesDisplay;
        const yaoDiv = document.createElement('div');
        yaoDiv.className = 'yao-line-result';

        const isYang = (value === 7 || value === 9);
        const titles = isYang ? state.yaoTitles : state.yaoTitlesYin;
        const title = titles[index];

        yaoDiv.innerHTML = `
            <span class="yao-name ${isMoving ? 'moving' : ''}">${title}</span>
            <span class="yao-value ${isYang ? 'yang' : 'yin'} ${isMoving ? 'moving' : ''}">${value}</span>
            <span class="yao-value ${isYang ? 'yang' : 'yin'}">${getYinYangSymbol(value)}</span>
        `;

        yaoLinesDisplay.appendChild(yaoDiv);
    }

    function getYinYangSymbol(value) {
        if (value === 6) return '⚋';
        if (value === 7) return '━━';
        if (value === 8) return '⚊';
        if (value === 9) return '━';
        return '?';
    }

    function showToast(message) {
        const toast = elements.toast;
        toast.textContent = message;
        toast.classList.add('visible');

        setTimeout(() => {
            toast.classList.remove('visible');
        }, 2000);
    }

    // ==================== 快速随机模式 ====================
    function quickDivination() {
        state.yaoValues = [];
        state.movingYaoIndices = [];

        for (let yao = 0; yao < 6; yao++) {
            let remaining = 49;

            for (let bian = 0; bian < 3; bian++) {
                const leftCount = Math.floor(Math.random() * (remaining - 1)) + 1;
                const rightCount = remaining - leftCount;
                const leftRemainder = calculateRemainder(leftCount);
                const rightRemainder = calculateRemainder(rightCount);
                const discard = leftRemainder + rightRemainder + 1;
                remaining -= discard;
            }

            let yaoValue = 0;
            let isMoving = false;

            switch (remaining) {
                case 24: yaoValue = 6; isMoving = true; break;
                case 28: yaoValue = 7; isMoving = false; break;
                case 32: yaoValue = 8; isMoving = false; break;
                case 36: yaoValue = 9; isMoving = true; break;
                default:
                    const rand = Math.random();
                    if (rand < 0.25) { yaoValue = 6; isMoving = true; }
                    else if (rand < 0.5) { yaoValue = 7; isMoving = false; }
                    else if (rand < 0.75) { yaoValue = 8; isMoving = false; }
                    else { yaoValue = 9; isMoving = true; }
            }

            state.yaoValues.push(yaoValue);
            if (isMoving) {
                state.movingYaoIndices.push(yao);
            }
        }

        setTimeout(() => {
            state.isProcessing = false;
            elements.quickProcessing.classList.remove('visible');
            completeDivination();
        }, 800);
    }

    // ==================== 完成演算 ====================
    function completeDivination() {
        state.isProcessing = true;

        // 本卦二进制：阳爻(7,9)=1，阴爻(6,8)=0
        const benBinary = state.yaoValues.map(v => (v === 7 || v === 9) ? 1 : 0);

        console.log('========== 变卦计算调试 ==========');
        console.log('爻值数组(从下到上:初=0,上=5):', state.yaoValues);
        console.log('动爻索引(从下到上):', state.movingYaoIndices);
        console.log('本卦binary:', JSON.stringify(benBinary));

        // 变卦计算：以本卦为基础，只翻转动爻位置
        // 动爻：老阳(9)→阴(0)，老阴(6)→阳(1)
        const bianBinary = [...benBinary];
        console.log('变卦翻转前:', JSON.stringify(bianBinary));

        state.movingYaoIndices.forEach(idx => {
            if (idx >= 0 && idx < 6) {
                bianBinary[idx] = bianBinary[idx] === 1 ? 0 : 1;
                console.log(`翻转动爻索引 ${idx} (${idx===0?'初':idx===1?'二':idx===2?'三':idx===3?'四':idx===4?'五':'上'}爻)`);
            }
        });

        console.log('变卦翻转后:', JSON.stringify(bianBinary));

        // 计算变卦卦象对象（如有）
        let bianHexagram = null;
        if (typeof getHexagramByBinary === 'function') {
            bianHexagram = getHexagramByBinary(bianBinary);
        }

        // 计算本卦卦象对象（用于弹窗显示和存储卦名）
        let benHexagram = null;
        if (typeof getHexagramByBinary === 'function') {
            benHexagram = getHexagramByBinary(benBinary);
        }

        localStorage.setItem('divinationResult', JSON.stringify({
            benBinary: benBinary,
            bianBinary: bianBinary,
            yaoValues: state.yaoValues,
            movingYaoIndices: state.movingYaoIndices,
            benGuaName: benHexagram ? benHexagram.name : '',
            bianGuaName: bianHexagram ? bianHexagram.name : '',
            userQuestion: localStorage.getItem('userQuestion') || ''
        }));

        elements.completionOverlay.classList.add('active');

        if (benHexagram) {
            elements.completionSymbol.textContent = benHexagram.symbol;
            elements.completionName.textContent = benHexagram.name + '卦';
        } else {
            elements.completionSymbol.textContent = '䷿';
            elements.completionName.textContent = '演算完成';
        }
    }

    function viewResult() {
        window.location.href = 'result.html';
    }

    // ==================== UI更新 ====================
    function updateUI() {
        const yaoNames = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];
        const currentYaoName = state.yaoIndex < 6 ? yaoNames[state.yaoIndex] : '完成';

        elements.currentYaoPosition.textContent = currentYaoName;
        elements.currentChangeNumber.textContent = (state.bianIndex + state.yaoIndex * 3 + 1) + ' / 18';
        elements.availableShiCao.textContent = state.stalkCount;

        const yaoProgress = (state.yaoIndex / 6) * 100;

        elements.progressFill.style.width = yaoProgress + '%';
        elements.progressYao.textContent = '爻：' + (state.yaoIndex + 1) + '/6';
        elements.progressChange.textContent = '变：' + (state.bianIndex + state.yaoIndex * 3 + 1) + '/18';

        if (state.yaoIndex < 6) {
            elements.progressTitle.textContent = '第' + (state.yaoIndex + 1) + '爻 · 第' + (state.bianIndex + 1) + '变';
        } else {
            elements.progressTitle.textContent = '演算完成';
        }
    }

    // ==================== 启动 ====================
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
