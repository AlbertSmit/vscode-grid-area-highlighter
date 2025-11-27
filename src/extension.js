const vscode = require('vscode');

/**
 * A palette of distinct colors to cycle through for different grid areas
 * @type {string[]}
 */
const COLORS = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8',
    '#F7DC6F', '#BB8FCE', '#F1948A', '#82E0AA', '#D7BDE2',
    '#F5B041', '#5DADE2', '#58D68D', '#EC7063', '#AF7AC5'
];

// Cache for decoration types: map[colorIndex][isGap][mask] -> DecorationType
// mask: 4 bits (Up, Right, Down, Left)
const decorationCache = new Map();

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
    console.log('Grid Area Highlighter is active');

    /** @type {vscode.TextEditor | undefined} */
    let activeEditor = vscode.window.activeTextEditor;
    /** @type {NodeJS.Timeout | undefined} */
    let timeout = undefined;

    if (activeEditor) {
        triggerUpdateDecorations();
    }

    vscode.window.onDidChangeActiveTextEditor(editor => {
        activeEditor = editor;
        if (editor) {
            triggerUpdateDecorations();
        }
    }, null, context.subscriptions);

    vscode.workspace.onDidChangeTextDocument(event => {
        if (activeEditor && event.document === activeEditor.document) {
            triggerUpdateDecorations();
        }
    }, null, context.subscriptions);

    function triggerUpdateDecorations() {
        if (timeout) {
            clearTimeout(timeout);
            timeout = undefined;
        }
        timeout = setTimeout(updateDecorations, 100);
    }

    function getDecorationType(colorIndex, isGap, mask) {
        const config = vscode.workspace.getConfiguration('gridHighlighter');
        const highlightMode = config.get('highlightMode', 'background');
        const color = COLORS[colorIndex];
        const key = `${colorIndex}-${isGap}-${mask}-${highlightMode}`;
        
        if (decorationCache.has(key)) {
            return decorationCache.get(key);
        }

        const sameUp = (mask & 1) !== 0;
        const sameRight = (mask & 2) !== 0;
        const sameDown = (mask & 4) !== 0;
        const sameLeft = (mask & 8) !== 0;

        const radius = '4px';
        const tl = !sameUp && !sameLeft ? radius : '0';
        const tr = !sameUp && !sameRight ? radius : '0';
        const br = !sameDown && !sameRight ? radius : '0';
        const bl = !sameDown && !sameLeft ? radius : '0';

        const borderRadius = isGap ? '0' : `${tl} ${tr} ${br} ${bl}`;
        
        // Read opacity settings from configuration
        const bgAlpha = config.get('backgroundOpacity', 0.2);
        const textAlpha = config.get('textOpacity', 1);

        let backgroundColor;
        let borderColor;

        if (highlightMode === 'outline') {
            backgroundColor = 'transparent';
            borderColor = color; // Use full color for outline
        } else {
            backgroundColor = hexToRgba(color, bgAlpha);
            borderColor = backgroundColor; // Border matches background in background mode
        }
        
        const borderStyle = '1px solid ' + borderColor;
        const borderTop = !sameUp ? borderStyle : 'none';
        const borderRight = !sameRight ? borderStyle : 'none';
        const borderBottom = !sameDown ? borderStyle : 'none';
        const borderLeft = !sameLeft ? borderStyle : 'none';

        const decoration = vscode.window.createTextEditorDecorationType({
            backgroundColor: backgroundColor,
            borderRadius: borderRadius,
            borderTop: borderTop,
            borderRight: borderRight,
            borderBottom: borderBottom,
            borderLeft: borderLeft,
            overviewRulerColor: color,
            overviewRulerLane: vscode.OverviewRulerLane.Right,
            fontWeight: 'bold',
            // Optional text color opacity (default fully opaque)
            color: hexToRgba('#000000', textAlpha)
        });

        decorationCache.set(key, decoration);
        return decoration;
    }

    function updateDecorations() {
        if (!activeEditor) {
            return;
        }

        const text = activeEditor.document.getText();
        
        // Clear all existing decorations
        decorationCache.forEach(d => activeEditor.setDecorations(d, []));
        
        const rangesToApply = new Map(); // key -> ranges[]

        const propertyRegex = /(?:grid-template-areas|grid-areas)\s*:\s*([^;]+);/g;
        let match;

        while ((match = propertyRegex.exec(text))) {
            const matchStartOffset = match.index;
            const valueString = match[1];
            
            const rowRegex = /(['"])(.*?)\1/g;
            let rowMatch;
            
            // Logical grid: string[][] (just area names)
            const logicalGrid = [];
            // Token ranges: Range[][] (corresponds to logicalGrid)
            const tokenRanges = [];
            // Gaps: { r, c, range }[] (gap after token at r,c)
            const gaps = [];
            
            const areaNeighbors = new Map(); 

            // 1. Parse and build logical grid and ranges
            let r = 0;
            while ((rowMatch = rowRegex.exec(valueString))) {
                const valueStartInMatch = match[0].indexOf(valueString);
                const rowGlobalOffset = matchStartOffset + valueStartInMatch + rowMatch.index;
                const rowContent = rowMatch[2];
                const quoteLength = 1;

                const tokenRegex = /\S+/g;
                let tokenMatch;
                
                const rowNames = [];
                const rowRanges = [];
                
                let lastTokenEnd = 0;
                let c = 0;

                while ((tokenMatch = tokenRegex.exec(rowContent))) {
                    const areaName = tokenMatch[0];
                    const tokenStart = tokenMatch.index;
                    const tokenEnd = tokenStart + areaName.length;

                    // Check for gap before this token (between c-1 and c)
                    if (c > 0 && tokenStart > lastTokenEnd) {
                        // There is visual space. Check if it's an internal gap for the same area
                        const prevName = rowNames[c-1];
                        if (prevName === areaName) {
                            const gapStartOffset = rowGlobalOffset + quoteLength + lastTokenEnd;
                            const gapEndOffset = rowGlobalOffset + quoteLength + tokenStart;
                            const startPos = activeEditor.document.positionAt(gapStartOffset);
                            const endPos = activeEditor.document.positionAt(gapEndOffset);
                            gaps.push({ r, c: c-1, range: new vscode.Range(startPos, endPos), name: areaName });
                        }
                    }

                    const startOffset = rowGlobalOffset + quoteLength + tokenStart;
                    const endOffset = rowGlobalOffset + quoteLength + tokenEnd;
                    const startPos = activeEditor.document.positionAt(startOffset);
                    const endPos = activeEditor.document.positionAt(endOffset);
                    
                    rowNames.push(areaName);
                    rowRanges.push(new vscode.Range(startPos, endPos));

                    lastTokenEnd = tokenEnd;
                    c++;
                }
                logicalGrid.push(rowNames);
                tokenRanges.push(rowRanges);
                r++;
            }

            // 2. Build adjacency graph for coloring
            // First, ensure ALL areas are in the map (even isolated ones)
            for (let r = 0; r < logicalGrid.length; r++) {
                for (let c = 0; c < logicalGrid[r].length; c++) {
                    const name = logicalGrid[r][c];
                    if (name === '.' || name === '...') continue;
                    
                    if (!areaNeighbors.has(name)) {
                        areaNeighbors.set(name, new Set());
                    }
                }
            }
            
            // Then build adjacency relationships
            for (let r = 0; r < logicalGrid.length; r++) {
                for (let c = 0; c < logicalGrid[r].length; c++) {
                    const name = logicalGrid[r][c];
                    if (name === '.' || name === '...') continue;

                    // Check neighbors
                    const deltas = [[-1, 0], [1, 0], [0, -1], [0, 1]];
                    for (const [dr, dc] of deltas) {
                        const nr = r + dr, nc = c + dc;
                        if (nr >= 0 && nr < logicalGrid.length && nc >= 0 && nc < logicalGrid[nr].length) {
                            const neighbor = logicalGrid[nr][nc];
                            if (neighbor !== '.' && neighbor !== '...' && neighbor !== name) {
                                areaNeighbors.get(name).add(neighbor);
                            }
                        }
                    }
                }
            }

            // 3. Assign colors
            const areaColors = new Map();
            const sortedAreas = Array.from(areaNeighbors.keys());
            
            for (const area of sortedAreas) {
                // Start with a hash-based color for consistency
                const hashColor = Math.abs(hashCode(area)) % COLORS.length;
                
                // Try to find a color that doesn't conflict with neighbors
                const neighbors = areaNeighbors.get(area);
                const usedColors = new Set();
                for (const neighbor of neighbors) {
                    if (areaColors.has(neighbor)) {
                        usedColors.add(areaColors.get(neighbor));
                    }
                }
                
                // If hash color is available, use it
                if (!usedColors.has(hashColor)) {
                    areaColors.set(area, hashColor);
                } else {
                    // Otherwise find the first available color
                    let finalColor = hashColor;
                    for (let i = 0; i < COLORS.length; i++) {
                        const candidateColor = (hashColor + i) % COLORS.length;
                        if (!usedColors.has(candidateColor)) {
                            finalColor = candidateColor;
                            break;
                        }
                    }
                    // Always assign a color, even if all neighbors use all colors
                    areaColors.set(area, finalColor);
                }
            }

            // 4. Determine decoration types for tokens
            for (let r = 0; r < logicalGrid.length; r++) {
                for (let c = 0; c < logicalGrid[r].length; c++) {
                    const name = logicalGrid[r][c];
                    if (name === '.' || name === '...') continue;

                    const colorIndex = areaColors.get(name);
                    // Safety check: if no color assigned, skip (shouldn't happen)
                    if (colorIndex === undefined) {
                        console.warn(`No color assigned for area: ${name}`);
                        continue;
                    }
                    
                    // Calculate mask: Up(1), Right(2), Down(4), Left(8)
                    let mask = 0;

                    // Up
                    if (r > 0 && c < logicalGrid[r-1].length && logicalGrid[r-1][c] === name) mask |= 1;
                    // Right
                    if (c < logicalGrid[r].length - 1 && logicalGrid[r][c+1] === name) mask |= 2;
                    // Down
                    if (r < logicalGrid.length - 1 && c < logicalGrid[r+1].length && logicalGrid[r+1][c] === name) mask |= 4;
                    // Left
                    if (c > 0 && logicalGrid[r][c-1] === name) mask |= 8;

                    const key = `${colorIndex}-false-${mask}`;
                    if (!rangesToApply.has(key)) {
                        rangesToApply.set(key, []);
                    }
                    
                    rangesToApply.get(key).push(tokenRanges[r][c]);
                }
            }

            // 5. Determine decoration types for gaps
            for (const gap of gaps) {
                const { r, c, range, name } = gap;
                const colorIndex = areaColors.get(name);
                
                // Safety check: if no color assigned, skip
                if (colorIndex === undefined) {
                    console.warn(`No color assigned for gap area: ${name}`);
                    continue;
                }

                // Gap is between c and c+1 in row r.
                // Left is c (same name), Right is c+1 (same name).
                let mask = 8 | 2; // Left | Right

                // Up: Check if grid[r-1][c] AND grid[r-1][c+1] are same name
                if (r > 0 && c < logicalGrid[r-1].length && c+1 < logicalGrid[r-1].length) {
                    if (logicalGrid[r-1][c] === name && logicalGrid[r-1][c+1] === name) {
                        mask |= 1;
                    }
                }
                
                // Down: Check if grid[r+1][c] AND grid[r+1][c+1] are same name
                if (r < logicalGrid.length - 1 && c < logicalGrid[r+1].length && c+1 < logicalGrid[r+1].length) {
                    if (logicalGrid[r+1][c] === name && logicalGrid[r+1][c+1] === name) {
                        mask |= 4;
                    }
                }

                const key = `${colorIndex}-true-${mask}`;
                if (!rangesToApply.has(key)) {
                    rangesToApply.set(key, []);
                }
                rangesToApply.get(key).push(range);
            }
        }

        // Apply decorations
        rangesToApply.forEach((ranges, key) => {
            const [colorIndex, isGapStr, mask] = key.split('-');
            const decoration = getDecorationType(parseInt(colorIndex), isGapStr === 'true', parseInt(mask));
            activeEditor.setDecorations(decoration, ranges);
        });
    }
}

/**
 * @param {string} str
 * @returns {number}
 */
function hashCode(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32bit integer
    }
    return hash;
}

/**
 * @param {string} hex
 * @param {number} alpha
 * @returns {string}
 */
function hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function deactivate() {}

module.exports = {
    activate,
    deactivate
};
