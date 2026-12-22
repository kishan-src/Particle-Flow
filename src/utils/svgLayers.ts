export interface SvgLayerInfo {
  id: string;
  label: string;
  visible: boolean;
  index: number;
}

export interface SvgTextNodeInfo {
  id: string;
  content: string;
}

export interface SvgColorSwatch {
  color: string;
  count: number;
}

const HEX_COLOR_RE = /#[0-9a-fA-F]{3,8}\b/g;

export function extractSvgColors(svgMarkup: string): SvgColorSwatch[] {
  const counts = new Map<string, number>();
  const matches = svgMarkup.match(HEX_COLOR_RE) ?? [];
  for (const raw of matches) {
    const normalized = raw.toLowerCase();
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([color, count]) => ({ color, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);
}

export function replaceSvgColor(
  svgMarkup: string,
  fromHex: string,
  toHex: string,
): string {
  if (!/^#[0-9a-fA-F]{3,8}$/.test(fromHex) || !/^#[0-9a-fA-F]{3,8}$/.test(toHex)) {
    return svgMarkup;
  }
  const escaped = fromHex.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return svgMarkup.replace(new RegExp(escaped, 'gi'), toHex);
}

export function parseSvgLayersFromString(svgMarkup: string): SvgLayerInfo[] {
  const layers: SvgLayerInfo[] = [];
  const regex = /<g\b([^>]*)>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(svgMarkup)) !== null) {
    const attrs = match[1] ?? '';
    const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
    const labelMatch = attrs.match(/\b(?:data-name|inkscape:label|aria-label)\s*=\s*["']([^"']+)["']/i);
    const hidden =
      /\bdisplay\s*=\s*["']none["']/i.test(attrs) ||
      /\bstyle\s*=\s*["'][^"']*display\s*:\s*none/i.test(attrs);
    const id = idMatch?.[1] ?? `layer-${idx + 1}`;
    const label = labelMatch?.[1] ?? id;
    layers.push({ id, label, visible: !hidden, index: idx });
    idx++;
  }
  return layers;
}

export function reorderArrayItem<T>(
  items: readonly T[],
  fromIndex: number,
  toIndex: number,
): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export const SAMPLE_EDITABLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360">
  <g id="bg-field" data-name="Background Field">
    <rect x="0" y="0" width="640" height="360" fill="#070709"/>
  </g>
  <g id="orbital-rings" data-name="Orbital Rings">
    <circle cx="320" cy="180" r="132" fill="none" stroke="#2a2a36" stroke-width="1"/>
    <ellipse cx="320" cy="180" rx="180" ry="64" fill="none" stroke="#aa88ff" stroke-width="1.5" transform="rotate(-18 320 180)"/>
    <ellipse cx="320" cy="180" rx="150" ry="44" fill="none" stroke="#dddddd" stroke-width="1" transform="rotate(24 320 180)"/>
  </g>
  <g id="nodes" data-name="Field Nodes">
    <circle cx="195" cy="128" r="4" fill="#aa88ff"/>
    <circle cx="445" cy="232" r="4" fill="#dddddd"/>
    <circle cx="320" cy="48" r="3" fill="#aa88ff"/>
  </g>
  <g id="typography" data-name="Typography">
    <text x="48" y="316" fill="#dddddd" font-family="monospace" font-size="18" letter-spacing="2">PARTICLE FLOW 01</text>
    <text x="48" y="338" fill="#8a8a8a" font-family="monospace" font-size="11" letter-spacing="1.5">SIGNED SURFACE FIELD</text>
  </g>
</svg>`;
