export function likeToRegExp(
  pattern: string,
  caseInsensitive: boolean,
  escapeChar: string | null = '\\'
): RegExp {
  let source = '';
  let escaping = false;
  for (const char of Array.from(pattern)) {
    const escaped: boolean = escaping;
    escaping = escapeChar !== null && !escaped && char === escapeChar;
    if (escaping) {
      continue;
    }
    if (!escaped && char === '%') {
      source += '.*';
    } else if (!escaped && char === '_') {
      source += '.';
    } else {
      source += char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  if (escaping && escapeChar !== null) {
    source += escapeChar.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + source + '$', 'su' + (caseInsensitive ? 'i' : ''));
}
