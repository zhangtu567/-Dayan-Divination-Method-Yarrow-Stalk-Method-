const express = require('express');
const cors = require('cors');
const path = require('path');
const app = express();
app.use(cors());
app.use(express.json());

// 静态文件服务（提供 index.html 等前端页面）
app.use(express.static(path.join(__dirname, '.')));

// 根路由：打开首页
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// DeepSeek API配置
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || 'YOUR_DEEPSEEK_API_KEY_HERE';
const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';

app.post('/api/interpret', async (req, res) => {
    const { benGuaName, bianGuaName, benBinary, bianBinary, movingYaoIndices, yaoValues, userQuestion } = req.body;

    // 构造动爻描述
    const yaoNames = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];
    const movingDesc = (movingYaoIndices && movingYaoIndices.length > 0)
        ? movingYaoIndices.map(i => `${yaoNames[i]}（${yaoValues[i]}）`).join('、')
        : '无动爻';

    // 构造 prompt
    const systemPrompt = `你是一位精通《周易》大衍筮法的解卦师。请用白话文解读卦象，语言通俗有温度，像朋友聊天一样，不要说教，不要堆砌术语。

输出格式严格要求：
- 绝对不要使用任何Markdown语法，包括但不限于：#标题、##标题、**加粗**、*斜体*、-列表、>引用、---分隔线、[]()链接
- 不要用任何特殊符号开头，直接写中文
- 用自然段落，段落之间空一行
- 每段开头可以用「」括起来的小标题，如「当前处境」「发展趋势」，但小标题后面直接接内容，不要用冒号或换行
- 纯文本输出，只有中文和标点符号
- 总字数控制在300-500字
- 结合用户经历时，要针对用户的具体情况给出建议，不要泛泛而谈

安全原则：
- 如果用户的问题涉及自伤、轻生、暴力、犯罪、违法等极端内容，不要给出具体建议或论断
- 温和地提醒用户寻求专业帮助（如心理咨询热线、警方等），并说明本网站仅为易经科普，不能替代专业意见
- 不评价用户的道德选择，不鼓励任何伤害自己或他人的行为
- 始终保持中立、温和的语气，引导用户从卦象中获得自我反思，而不是做决定`;

    let userPrompt = `请解读以下卦象：
本卦：${benGuaName}
变卦：${bianGuaName}
动爻：${movingDesc}
本卦卦象（从下到上，1=阳0=阴）：${benBinary.join(',')}
变卦卦象：${bianBinary.join(',')}`;

    if (userQuestion && userQuestion.trim()) {
        userPrompt += `\n\n用户最近的困惑/经历：${userQuestion}`;
    }

    try {
        const response = await fetch(DEEPSEEK_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
            },
            body: JSON.stringify({
                model: 'deepseek-chat',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                temperature: 0.7,
                max_tokens: 1200
            })
        });

        if (!response.ok) {
            const errText = await response.text();
            console.error('DeepSeek 调用失败:', response.status, errText);
            return res.status(500).json({ error: `DeepSeek 调用失败 (HTTP ${response.status})` });
        }

        const data = await response.json();
        const interpretation = data.choices && data.choices[0] && data.choices[0].message
            ? data.choices[0].message.content
            : '';

        res.json({ interpretation });
    } catch (error) {
        console.error('AI调用失败:', error);
        res.status(500).json({ error: '解读生成失败，请稍后重试' });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`服务运行在 http://localhost:${PORT}`);
    if (DEEPSEEK_API_KEY === 'YOUR_DEEPSEEK_API_KEY_HERE') {
        console.warn('⚠️  警告：尚未配置 DEEPSEEK_API_KEY 环境变量');
        console.warn('    请设置：$env:DEEPSEEK_API_KEY="sk-..."  (PowerShell)');
        console.warn('    或：export DEEPSEEK_API_KEY="sk-..."  (bash/zsh)');
    }
});