// the full name of what a link leads to, shown on hover: the anchor, which C++ cuts the namespace from
export function qualifiedName(url: string) {
  const anchor = url.split('#')[1];
  if (!anchor) return undefined;
  return url.includes('/cpp/') ? `endstone::${decodeURIComponent(anchor)}` : decodeURIComponent(anchor);
}
