function extractJson(text) {
    if (!text) return "";
    
    // 1. Remove markdown code blocks if present
    let cleaned = text.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
    
    // 2. Find the first occurrence of [ or {
    const startBracket = cleaned.match(/[\[\{]/);
    if (!startBracket) return cleaned;
    
    const startIdx = startBracket.index;
    const charStack = [];
    const openingChar = startBracket[0];
    const closingChar = openingChar === '[' ? ']' : '}';
    
    let endIdx = -1;
    for (let i = startIdx; i < cleaned.length; i++) {
        const char = cleaned[i];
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
        return cleaned.substring(startIdx, endIdx + 1);
    }
    
    return cleaned;
}

module.exports = { extractJson };
