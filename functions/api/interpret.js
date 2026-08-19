export async function onRequestPost(context) {
    const { request, env } = context;

    const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
    };

    const DEEPSEEK_API_KEY = env.DEEPSEEK_API_KEY;
    if (!DEEPSEEK_API_KEY) {
        return new Response(JSON.stringify({ error: '未配置 DEEPSEEK_API_KEY 环境变量' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders },
        });
    }
    const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';

    try {
        const body = await request.json();
        const { benGuaName, bianGuaName, benBinary, bianBinary, movingYaoIndices, yaoValues, userQuestion } = body;

        const yaoNames = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];
        const movingDesc = (movingYaoIndices && movingYaoIndices.length > 0)
            ? movingYaoIndices.map(i => `${yaoNames[i]}（${yaoValues[i]}）`).join('、')
            : '无动爻';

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
- 始终保持中立、温和的语气，引导用户从卦象中获得自我反思，而不是做决定

输出要求：
1. 直接给出解读内容，不要在开头或结尾添加任何免责声明、版权声明、AI生成声明
2. 不要出现'以上解读由AI生成'、'仅供参考'、'仅供娱乐'等类似语句
3. 不要出现'作为一个AI'、'我无法'等自我指涉的语句
4. 直接输出解读正文即可`;

        let userPrompt = `请解读以下卦象：
本卦：${benGuaName || '未知卦象'}
变卦：${bianGuaName || '未知卦象'}
动爻：${movingDesc}
本卦卦象（从下到上，1=阳0=阴）：${Array.isArray(benBinary) ? benBinary.join(',') : '未知'}
变卦卦象：${Array.isArray(bianBinary) ? bianBinary.join(',') : '未知'}`;

        if (userQuestion && userQuestion.trim()) {
            userPrompt += `\n\n用户最近的困惑/经历：${userQuestion}`;
        }

        userPrompt += '\n\n请直接输出解读，不要添加任何免责声明或结束语。';

        const response = await fetch(DEEPSEEK_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
            },
            body: JSON.stringify({
                model: 'deepseek-chat',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt },
                ],
                temperature: 0.7,
                max_tokens: 1200,
            }),
        });

        if (!response.ok) {
            const errText = await response.text();
            console.error('DeepSeek 调用失败:', response.status, errText);
            return new Response(JSON.stringify({ error: `DeepSeek 调用失败 (HTTP ${response.status})` }), {
                status: 500,
                headers: { 'Content-Type': 'application/json', ...corsHeaders },
            });
        }

        const data = await response.json();
        const interpretation = data.choices && data.choices[0] && data.choices[0].message
            ? data.choices[0].message.content
            : '';

        return new Response(JSON.stringify({ interpretation }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders },
        });
    } catch (error) {
        console.error('AI调用失败:', error);
        return new Response(JSON.stringify({ error: '解读生成失败，请稍后重试' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders },
        });
    }
}

export async function onRequestOptions() {
    return new Response(null, {
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
        },
    });
}
