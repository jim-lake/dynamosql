export function likeToRegExp(
  pattern: string,
  caseInsensitive: boolean
): RegExp {
  const escaped = pattern
    .replaceAll(/[.+^${}()|[\]\\]/g, '\\$&')
    .replaceAll('%', '.*')
    .replaceAll('_', '.');
  return new RegExp('^' + escaped + '$', caseInsensitive ? 'i' : '');
}
