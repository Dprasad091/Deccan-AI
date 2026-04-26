function extractJson(text) {
    // 1. Find the first occurrence of [ or {
    const startBracket = text.match(/[\[\{]/);
    if (!startBracket) return text;
    
    const startIdx = startBracket.index;
    const charStack = [];
    const openingChar = startBracket[0];
    const closingChar = openingChar === '[' ? ']' : '}';
    
    let endIdx = -1;
    for (let i = startIdx; i < text.length; i++) {
        const char = text[i];
        if (char === openingChar) {
            charStack.push(char);
        } else if (char === closingChar) {
            charStack.pop();
            if (charStack.length === 0) {
                endIdx = i;
                break;
            }
        }
    }
    
    if (endIdx !== -1) {
        return text.substring(startIdx, endIdx + 1);
    }
    
    return text;
}

module.exports = { extractJson };
