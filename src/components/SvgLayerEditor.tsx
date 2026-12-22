import { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, RotateCcw } from 'lucide-react';
import {
  SAMPLE_EDITABLE_SVG,
  extractSvgColors,
  reorderArrayItem,
  replaceSvgColor,
} from '../utils/svgLayers';

interface LayerItem {
  key: string;
  label: string;
  visible: boolean;
}

interface TextItem {
  index: number;
  value: string;
}

export function SvgLayerEditor() {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rawSvg, setRawSvg] = useState(SAMPLE_EDITABLE_SVG);
  const [layers, setLayers] = useState<LayerItem[]>([]);
  const [texts, setTexts] = useState<TextItem[]>([]);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [newColor, setNewColor] = useState<string>('#aa88ff');
  const svgDocRef = useRef<SVGSVGElement | null>(null);

  const sanitizedSvg = useMemo(() => {
    return DOMPurify.sanitize(rawSvg, {
      USE_PROFILES: { svg: true },
    });
  }, [rawSvg]);

  const colors = useMemo(() => extractSvgColors(rawSvg), [rawSvg]);

  useEffect(() => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(sanitizedSvg, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;

    const groups = Array.from(svgEl.querySelectorAll(':scope > g'));
    const nextLayers: LayerItem[] = groups.map((g, i) => ({
      key: g.getAttribute('id') || `layer-${i + 1}`,
      label:
        g.getAttribute('data-name') ||
        g.getAttribute('aria-label') ||
        g.getAttribute('id') ||
        `Layer ${i + 1}`,
      visible: g.getAttribute('display') !== 'none',
    }));
    setLayers(nextLayers);

    const textEls = Array.from(svgEl.querySelectorAll('text'));
    setTexts(textEls.map((el, i) => ({ index: i, value: el.textContent ?? '' })));
    svgDocRef.current = svgEl;

    if (colors.length > 0 && !selectedColor) {
      setSelectedColor(colors[0].color);
      setNewColor(colors[0].color);
    }
  }, [sanitizedSvg]);

  const updateSvgDom = (mutator: (svgEl: SVGSVGElement) => void) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(sanitizedSvg, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;
    mutator(svgEl);
    const serialized = new XMLSerializer().serializeToString(svgEl);
    setRawSvg(serialized);
  };

  const toggleLayerVisibility = (idx: number) => {
    updateSvgDom((svgEl) => {
      const groups = Array.from(svgEl.querySelectorAll(':scope > g'));
      const target = groups[idx];
      if (!target) return;
      if (target.getAttribute('display') === 'none') {
        target.removeAttribute('display');
      } else {
        target.setAttribute('display', 'none');
      }
    });
  };

  const moveLayer = (idx: number, delta: number) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= layers.length) return;
    updateSvgDom((svgEl) => {
      const groups = Array.from(svgEl.querySelectorAll(':scope > g'));
      const reordered = reorderArrayItem(groups, idx, nextIdx);
      for (const g of groups) {
        g.remove();
      }
      for (const g of reordered) {
        svgEl.appendChild(g);
      }
    });
  };

  const handleTextChange = (textIndex: number, value: string) => {
    updateSvgDom((svgEl) => {
      const textEls = Array.from(svgEl.querySelectorAll('text'));
      const el = textEls[textIndex];
      if (el) el.textContent = value;
    });
  };

  const handleRecolor = () => {
    if (!selectedColor || !newColor) return;
    setRawSvg((prev) => replaceSvgColor(prev, selectedColor, newColor));
    setSelectedColor(newColor);
  };

  const handleExport = () => {
    const clean = DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
    const blob = new Blob([clean], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'particle-flow-layered-study.svg';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError('Describe the layered vector graphic you want to generate.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/gemini/svg-layers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed }),
      });
      const data = (await res.json()) as { svg?: string; error?: string };
      if (!res.ok || !data.svg) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      setRawSvg(data.svg);
      setSelectedColor('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to generate layered SVG right now.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 text-[12px]" style={{ textTransform: 'none' }}>
      <form onSubmit={handleGenerate} className="flex flex-col gap-2">
        <label htmlFor="svg-prompt" className="text-[11px] uppercase text-[#8a8a8a]">
          Generate editable SVG layers (Nano Banana 3 · paid key)
        </label>
        <div className="flex gap-2">
          <input
            id="svg-prompt"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Geometric acoustic wave diagram with clean labels"
            className="min-w-0 flex-1 border border-[#2a2a2a] bg-black px-3 py-2 text-[12px] text-[#dddddd] placeholder:text-[#555555] focus:border-[#aa88ff] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="shrink-0 cursor-pointer bg-[#e6e6e6] px-3 py-2 text-[11px] uppercase text-black transition-colors hover:bg-white disabled:opacity-50"
          >
            {loading ? 'Working' : 'Generate'}
          </button>
        </div>
        {error && (
          <p className="border border-[#4a2b3d] bg-[#1a0f15] px-3 py-2 text-[11px] text-[#ff9bb8]">
            {error}
          </p>
        )}
      </form>

      <div className="overflow-hidden border border-[#2a2a2a] bg-[#070709]">
        <div
          className="flex min-h-[180px] items-center justify-center p-2 [&>svg]:max-h-[220px] [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] uppercase text-[#8a8a8a]">
          Layers ({layers.length})
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setRawSvg(SAMPLE_EDITABLE_SVG);
              setError(null);
            }}
            className="inline-flex cursor-pointer items-center gap-1 border border-[#2a2a2a] px-2 py-1 text-[11px] uppercase text-[#cfcfcf] hover:border-[#aa88ff] hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex cursor-pointer items-center gap-1 bg-[#aa88ff] px-2.5 py-1 text-[11px] uppercase text-black hover:bg-[#bfa3ff]"
          >
            <Download className="h-3 w-3" />
            Export .svg
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1 border-t border-[#2a2a2a] pt-2">
        {layers.map((layer, idx) => (
          <div
            key={`${layer.key}-${idx}`}
            className="flex items-center justify-between border border-[#1c1c1c] bg-[#0d0d0f] px-2.5 py-1.5"
          >
            <span
              className={`truncate text-[11px] ${
                layer.visible ? 'text-[#dddddd]' : 'text-[#5a5a5a] line-through'
              }`}
            >
              {layer.label}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={`Move ${layer.label} up`}
                disabled={idx === 0}
                onClick={() => moveLayer(idx, -1)}
                className="cursor-pointer p-1 text-[#8a8a8a] hover:text-white disabled:opacity-30"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Move ${layer.label} down`}
                disabled={idx === layers.length - 1}
                onClick={() => moveLayer(idx, 1)}
                className="cursor-pointer p-1 text-[#8a8a8a] hover:text-white disabled:opacity-30"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.label}`}
                onClick={() => toggleLayerVisibility(idx)}
                className="cursor-pointer p-1 text-[#8a8a8a] hover:text-[#aa88ff]"
              >
                {layer.visible ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        ))}
      </div>

      {texts.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-[#2a2a2a] pt-2">
          <span className="text-[11px] uppercase text-[#8a8a8a]">Text nodes</span>
          {texts.map((t) => (
            <input
              key={t.index}
              type="text"
              aria-label={`Edit SVG text node ${t.index + 1}`}
              value={t.value}
              onChange={(e) => handleTextChange(t.index, e.target.value)}
              className="border border-[#2a2a2a] bg-black px-2.5 py-1.5 text-[11px] text-[#dddddd] focus:border-[#aa88ff] focus:outline-none"
            />
          ))}
        </div>
      )}

      {colors.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-[#2a2a2a] pt-2">
          <span className="text-[11px] uppercase text-[#8a8a8a]">Colors</span>
          <div className="flex flex-wrap items-center gap-2">
            {colors.slice(0, 8).map((swatch) => (
              <button
                key={swatch.color}
                type="button"
                aria-label={`Select color ${swatch.color}`}
                onClick={() => {
                  setSelectedColor(swatch.color);
                  setNewColor(swatch.color);
                }}
                className={`h-6 w-6 cursor-pointer border ${
                  selectedColor === swatch.color
                    ? 'border-white'
                    : 'border-[#2a2a2a]'
                }`}
                style={{ backgroundColor: swatch.color }}
              />
            ))}
            <input
              type="color"
              aria-label="Replacement SVG color"
              value={newColor.length === 7 ? newColor : '#aa88ff'}
              onChange={(e) => setNewColor(e.target.value)}
              className="h-6 w-8 cursor-pointer border border-[#2a2a2a] bg-black"
            />
            <button
              type="button"
              onClick={handleRecolor}
              className="cursor-pointer border border-[#2a2a2a] px-2 py-1 text-[11px] uppercase text-[#cfcfcf] hover:border-[#aa88ff] hover:text-white"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
