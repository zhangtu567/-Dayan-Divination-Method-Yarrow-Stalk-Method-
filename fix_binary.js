// 八卦三爻映射（从下到上）
const trigramMap = {
  '乾': [1,1,1],
  '兑': [1,1,0],
  '离': [1,0,1],
  '震': [1,0,0],
  '巽': [0,1,1],
  '坎': [0,1,0],
  '艮': [0,0,1],
  '坤': [0,0,0]
};

// 64卦上下卦对照表
const hexagramTrigrams = {
  1: ['乾','乾'], 2: ['坤','坤'], 3: ['震','坎'], 4: ['坎','艮'],
  5: ['乾','坎'], 6: ['坎','乾'], 7: ['坎','坤'], 8: ['坤','坎'],
  9: ['乾','巽'], 10: ['兑','乾'], 11: ['乾','坤'], 12: ['坤','乾'],
  13: ['离','乾'], 14: ['乾','离'], 15: ['艮','坤'], 16: ['坤','震'],
  17: ['震','兑'], 18: ['巽','艮'], 19: ['兑','坤'], 20: ['坤','巽'],
  21: ['震','离'], 22: ['离','艮'], 23: ['坤','艮'], 24: ['震','坤'],
  25: ['震','乾'], 26: ['乾','艮'], 27: ['震','艮'], 28: ['巽','兑'],
  29: ['坎','坎'], 30: ['离','离'], 31: ['艮','兑'], 32: ['巽','震'],
  33: ['艮','乾'], 34: ['乾','震'], 35: ['坤','离'], 36: ['离','坤'],
  37: ['离','巽'], 38: ['兑','离'], 39: ['艮','坎'], 40: ['坎','震'],
  41: ['兑','艮'], 42: ['震','巽'], 43: ['乾','兑'], 44: ['巽','乾'],
  45: ['坤','兑'], 46: ['巽','坤'], 47: ['坎','兑'], 48: ['巽','坎'],
  49: ['离','兑'], 50: ['巽','离'], 51: ['震','震'], 52: ['艮','艮'],
  53: ['艮','巽'], 54: ['兑','震'], 55: ['离','震'], 56: ['艮','离'],
  57: ['巽','巽'], 58: ['兑','兑'], 59: ['坎','巽'], 60: ['兑','坎'],
  61: ['兑','巽'], 62: ['艮','震'], 63: ['离','坎'], 64: ['坎','离']
};

// 读取hexagramsDB.js文件
const fs = require('fs');
const content = fs.readFileSync('assets/scripts/hexagramsDB.js', 'utf8');

// 移除文件结尾的导出代码（稍后会重新添加）
let mainContent = content.replace(/\/\*\*[\s\S]*?module\.exports[\s\S]*?\}\s*$/m, '').trimEnd();

// 查找所有卦条目
const hexagramRegex = /\{[\s\S]*?index:\s*(\d+)[\s\S]*?name:\s*"([^"]+)"[\s\S]*?symbol:\s*"([^"]+)"[\s\S]*?binary:\s*\[[\d,\s]+\][\s\S]*?\}/g;

// 临时存储卦条目
const entries = [];
let match;
while ((match = hexagramRegex.exec(mainContent)) !== null) {
  entries.push({
    full: match[0],
    index: parseInt(match[1]),
    name: match[2],
    symbol: match[3]
  });
}

console.log(`共找到 ${entries.length} 个卦条目`);

// 替换每个卦的binary字段
let updatedContent = mainContent;
entries.forEach(entry => {
  const trigrams = hexagramTrigrams[entry.index];
  if (!trigrams) {
    console.warn(`卦 ${entry.index} (${entry.name}) 没有上下卦对照表数据`);
    return;
  }

  const lowerTrigram = trigramMap[trigrams[0]];
  const upperTrigram = trigramMap[trigrams[1]];

  if (!lowerTrigram || !upperTrigram) {
    console.warn(`卦 ${entry.index} (${entry.name}) 上下卦 ${trigrams.join(',')} 映射失败`);
    return;
  }

  const newBinary = [...lowerTrigram, ...upperTrigram];
  const newBinaryStr = `[${newBinary.join(', ')}]`;

  // 替换该卦的binary
  const oldBinaryRegex = new RegExp(`(index:\\s*${entry.index}[\\s\\S]*?name:\\s*"${entry.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[\\s\\S]*?symbol:\\s*"[^"]+"[\\s\\S]*?binary:\\s*)\\[[\\d,\\s]+\\]`);
  const before = updatedContent.length;
  updatedContent = updatedContent.replace(oldBinaryRegex, (match, prefix) => prefix + newBinaryStr);

  if (updatedContent.length === before) {
    console.warn(`卦 ${entry.index} (${entry.name}) binary替换失败`);
  } else {
    console.log(`卦 ${entry.index} (${entry.name}): ${trigrams[0]}+${trigrams[1]} → ${newBinaryStr}`);
  }
});

// 添加导出代码
const exportCode = `

/**
 * 通过卦名查找卦对象
 * @param {string} name - 卦名
 * @returns {Object|null}
 */
function getHexagramByName(name) {
    for (let i = 0; i < hexagramsDB.length; i++) {
        if (hexagramsDB[i].name === name) {
            return hexagramsDB[i];
        }
    }
    return null;
}

/**
 * 通过卦序查找卦对象
 * @param {number} index - 卦序（1-64）
 * @returns {Object|null}
 */
function getHexagramByIndex(index) {
    for (let i = 0; i < hexagramsDB.length; i++) {
        if (hexagramsDB[i].index === index) {
            return hexagramsDB[i];
        }
    }
    return null;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { hexagramsDB, getHexagramByBinary, getHexagramByName, getHexagramByIndex };
}`;

updatedContent = updatedContent.trimEnd() + exportCode + '\n';

// 写回文件
fs.writeFileSync('assets/scripts/hexagramsDB.js', updatedContent, 'utf8');
console.log('hexagramsDB.js 已更新');