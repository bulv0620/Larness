export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface Rgba extends Rgb {
  a: number;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(255, value));
}

export function parseColor(input: string): Rgba {
  const value = input.trim().toLowerCase();
  if (value.startsWith("#")) {
    const hex = value.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const parts = [...hex].map((char) => Number.parseInt(`${char}${char}`, 16));
      return {
        r: parts[0] ?? 0,
        g: parts[1] ?? 0,
        b: parts[2] ?? 0,
        a: parts.length === 4 ? (parts[3] ?? 255) / 255 : 1,
      };
    }
    if (hex.length === 6 || hex.length === 8) {
      return {
        r: Number.parseInt(hex.slice(0, 2), 16),
        g: Number.parseInt(hex.slice(2, 4), 16),
        b: Number.parseInt(hex.slice(4, 6), 16),
        a: hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1,
      };
    }
    throw new Error(`Unsupported hex color: ${input}`);
  }
  const match = /^rgba?\(([^)]+)\)$/.exec(value);
  if (match) {
    const parts = (match[1] ?? "").split(/[,/]/).map((part) => Number.parseFloat(part.trim()));
    if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) {
      throw new Error(`Unsupported rgb color: ${input}`);
    }
    return {
      r: clamp(parts[0] ?? 0),
      g: clamp(parts[1] ?? 0),
      b: clamp(parts[2] ?? 0),
      a: parts[3] === undefined ? 1 : Math.max(0, Math.min(1, parts[3])),
    };
  }
  throw new Error(`Unsupported color: ${input}`);
}

export function composite(foreground: string, background: string): Rgb {
  const fg = parseColor(foreground);
  const bg = parseColor(background);
  if (bg.a < 1) {
    throw new Error("background must be opaque for composite()");
  }
  return {
    r: clamp(fg.r * fg.a + bg.r * (1 - fg.a)),
    g: clamp(fg.g * fg.a + bg.g * (1 - fg.a)),
    b: clamp(fg.b * fg.a + bg.b * (1 - fg.a)),
  };
}

export function relativeLuminance(rgb: Rgb): number {
  const linear = (channel: number): number => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b);
}

export function contrastRatio(foreground: string, background: string): number {
  const fg = composite(foreground, background);
  const bg = parseColor(background);
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}
