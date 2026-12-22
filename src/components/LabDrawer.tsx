import { useState } from 'react';
import { X } from 'lucide-react';
import { SvgLayerEditor } from './SvgLayerEditor';

import {
  DEFAULT_AUDIO_TUNING,
  type AudioTuning,
} from '../utils/audioBands';

type LabTab = 'quick' | 'think' | 'image' | 'svg' | 'video' | 'audio';

interface LabDrawerProps {
  open: boolean;
  onClose: () => void;
  audioTuning: AudioTuning;
  onChangeAudioTuning: (next: Partial<AudioTuning>) => void;
  micActive: boolean;
  onToggleMic: () => void;
}

const TABS: { id: LabTab; label: string }[] = [
  { id: 'quick', label: 'Quick' },
  { id: 'think', label: 'Think' },
  { id: 'image', label: 'Image' },
  { id: 'svg', label: 'SVG' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
];

export function LabDrawer({
  open,
  onClose,
  audioTuning,
  onChangeAudioTuning,
  micActive,
  onToggleMic,
}: LabDrawerProps) {
  const [tab, setTab] = useState<LabTab>('quick');

  // Quick (gemini-3.5-flash-lite)
  const [quickPrompt, setQuickPrompt] = useState('');
  const [quickOutput, setQuickOutput] = useState('');
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);

  // Think (gemini-4-carbon, thinking_level: high)
  const [thinkPrompt, setThinkPrompt] = useState('');
  const [thinkOutput, setThinkOutput] = useState('');
  const [thinkLoading, setThinkLoading] = useState(false);
  const [thinkError, setThinkError] = useState<string | null>(null);

  // Image (gemini-nano-banana-3, 1K / 2K / 4K)
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageSize, setImageSize] = useState<'1K' | '2K' | '4K'>('1K');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  // Video (gemini-omni-1.2-flash, 16:9 / 9:16)
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [videoPhoto, setVideoPhoto] = useState<{
    dataUrl: string;
    mimeType: string;
    base64: string;
    name: string;
  } | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  if (!open) return null;

  const submitQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim()) {
      setQuickError('Enter a question or rendering note to analyze.');
      return;
    }
    setQuickLoading(true);
    setQuickError(null);
    setQuickOutput('');
    try {
      const res = await fetch('/api/gemini/quick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: quickPrompt.trim() }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setQuickOutput(data.text || '');
    } catch (err) {
      setQuickError(
        err instanceof Error ? err.message : 'Quick request failed.',
      );
    } finally {
      setQuickLoading(false);
    }
  };

  const submitThink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thinkPrompt.trim()) {
      setThinkError('Enter a complex shader, math, or architecture query.');
      return;
    }
    setThinkLoading(true);
    setThinkError(null);
    setThinkOutput('');
    try {
      const res = await fetch('/api/gemini/think', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: thinkPrompt.trim() }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setThinkOutput(data.text || '');
    } catch (err) {
      setThinkError(
        err instanceof Error ? err.message : 'Deep thinking request failed.',
      );
    } finally {
      setThinkLoading(false);
    }
  };

  const submitImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imagePrompt.trim()) {
      setImageError('Describe the study image to render.');
      return;
    }
    setImageLoading(true);
    setImageError(null);
    setImageUrl(null);
    try {
      const res = await fetch('/api/gemini/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: imagePrompt.trim(), imageSize }),
      });
      const data = (await res.json()) as { imageUrl?: string; error?: string };
      if (!res.ok || !data.imageUrl) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setImageUrl(data.imageUrl);
    } catch (err) {
      setImageError(
        err instanceof Error ? err.message : 'Image generation failed.',
      );
    } finally {
      setImageLoading(false);
    }
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setVideoError('Upload a PNG, JPEG, or WebP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const comma = dataUrl.indexOf(',');
      const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
      setVideoPhoto({
        dataUrl,
        mimeType: file.type,
        base64,
        name: file.name,
      });
      setVideoError(null);
    };
    reader.readAsDataURL(file);
  };

  const submitVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoPhoto) {
      setVideoError('Upload a source photo before generating video.');
      return;
    }
    setVideoLoading(true);
    setVideoError(null);
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
      setVideoUrl(null);
    }
    try {
      const res = await fetch('/api/gemini/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: videoPrompt.trim() || 'Subtle cinematic camera drift with soft ambient motion.',
          aspectRatio: videoAspect,
          imageBase64: videoPhoto.base64,
          mimeType: videoPhoto.mimeType,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      setVideoUrl(URL.createObjectURL(blob));
    } catch (err) {
      setVideoError(
        err instanceof Error ? err.message : 'Video generation failed.',
      );
    } finally {
      setVideoLoading(false);
    }
  };

  return (
    <aside
      role="dialog"
      aria-label="Particle Flow Research Lab"
      className="fixed right-6 bottom-16 z-30 flex max-h-[calc(100vh-110px)] w-[min(460px,calc(100vw-48px))] flex-col border border-[#2a2a2a] bg-[#0a0a0a] text-[#dddddd]"
      style={{ pointerEvents: 'auto' }}
    >
      <div className="flex items-center justify-between border-b border-[#2a2a2a] px-4 py-3">
        <span className="text-[12px] uppercase text-[#aa88ff]">
          [research lab]
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close research lab"
          className="cursor-pointer p-1 text-[#8a8a8a] hover:text-white focus-visible:outline-1 focus-visible:outline-[#aa88ff]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Lab tools"
        className="flex border-b border-[#2a2a2a]"
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`flex-1 cursor-pointer border-r border-[#1c1c1c] px-2 py-2.5 text-[11px] uppercase last:border-r-0 transition-colors ${
              tab === item.id
                ? 'bg-[#e6e6e6] text-black'
                : 'bg-[#0a0a0a] text-[#cfcfcf] hover:bg-[#1c1c1c] hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="pf-scrollbar-hide overflow-y-auto p-4">
        {tab === 'quick' && (
          <form
            onSubmit={submitQuick}
            className="flex flex-col gap-3 text-[12px]"
            style={{ textTransform: 'none' }}
          >
            <label htmlFor="quick-input" className="text-[11px] uppercase text-[#8a8a8a]">
              Low-latency notes (gemini-3.5-flash-lite)
            </label>
            <textarea
              id="quick-input"
              rows={3}
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder="Explain why analytic curl noise stays divergence-free."
              className="w-full resize-none border border-[#2a2a2a] bg-black p-2.5 text-[12px] text-[#dddddd] placeholder:text-[#555555] focus:border-[#aa88ff] focus:outline-none"
            />
            <button
              type="submit"
              disabled={quickLoading}
              className="cursor-pointer self-start bg-[#e6e6e6] px-4 py-2 text-[11px] uppercase text-black hover:bg-white disabled:opacity-50"
            >
              {quickLoading ? 'Running' : 'Send'}
            </button>
            {quickError && (
              <p className="border border-[#4a2b3d] bg-[#1a0f15] px-3 py-2 text-[11px] text-[#ff9bb8]">
                {quickError}
              </p>
            )}
            {quickOutput && (
              <div className="whitespace-pre-wrap border border-[#2a2a2a] bg-black p-3 text-[12px] leading-relaxed text-[#dddddd]">
                {quickOutput}
              </div>
            )}
          </form>
        )}

        {tab === 'think' && (
          <form
            onSubmit={submitThink}
            className="flex flex-col gap-3 text-[12px]"
            style={{ textTransform: 'none' }}
          >
            <p className="border border-[#2a2a2a] bg-[#111114] px-3 py-2 text-[11px] text-[#8a8a8a]">
              Uses gemini-4-carbon with high thinking depth. Requires a billing-enabled API key in Settings &gt; Secrets.
            </p>
            <label htmlFor="think-input" className="text-[11px] uppercase text-[#8a8a8a]">
              Deep reasoning query
            </label>
            <textarea
              id="think-input"
              rows={3}
              value={thinkPrompt}
              onChange={(e) => setThinkPrompt(e.target.value)}
              placeholder="Derive a stable Jacobi iteration count for a 256×256 incompressible fluid pass."
              className="w-full resize-none border border-[#2a2a2a] bg-black p-2.5 text-[12px] text-[#dddddd] placeholder:text-[#555555] focus:border-[#aa88ff] focus:outline-none"
            />
            <button
              type="submit"
              disabled={thinkLoading}
              className="cursor-pointer self-start bg-[#e6e6e6] px-4 py-2 text-[11px] uppercase text-black hover:bg-white disabled:opacity-50"
            >
              {thinkLoading ? 'Thinking' : 'Analyze'}
            </button>
            {thinkError && (
              <p className="border border-[#4a2b3d] bg-[#1a0f15] px-3 py-2 text-[11px] text-[#ff9bb8]">
                {thinkError}
              </p>
            )}
            {thinkOutput && (
              <div className="whitespace-pre-wrap border border-[#2a2a2a] bg-black p-3 text-[12px] leading-relaxed text-[#dddddd]">
                {thinkOutput}
              </div>
            )}
          </form>
        )}

        {tab === 'image' && (
          <form
            onSubmit={submitImage}
            className="flex flex-col gap-3 text-[12px]"
            style={{ textTransform: 'none' }}
          >
            <p className="border border-[#2a2a2a] bg-[#111114] px-3 py-2 text-[11px] text-[#8a8a8a]">
              Uses gemini-nano-banana-3. Requires a billing-enabled API key in Settings &gt; Secrets.
            </p>
            <label htmlFor="image-input" className="text-[11px] uppercase text-[#8a8a8a]">
              Image prompt
            </label>
            <textarea
              id="image-input"
              rows={2}
              value={imagePrompt}
              onChange={(e) => setImagePrompt(e.target.value)}
              placeholder="Translucent glass torus suspended over pure black with soft lavender caustics."
              className="w-full resize-none border border-[#2a2a2a] bg-black p-2.5 text-[12px] text-[#dddddd] placeholder:text-[#555555] focus:border-[#aa88ff] focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1" role="group" aria-label="Image resolution">
                {(['1K', '2K', '4K'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setImageSize(sz)}
                    className={`cursor-pointer px-3 py-1.5 text-[11px] uppercase ${
                      imageSize === sz
                        ? 'bg-[#aa88ff] text-black'
                        : 'bg-[#1c1c1c] text-[#cfcfcf] hover:text-white'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={imageLoading}
                className="cursor-pointer bg-[#e6e6e6] px-4 py-1.5 text-[11px] uppercase text-black hover:bg-white disabled:opacity-50"
              >
                {imageLoading ? 'Rendering' : 'Render'}
              </button>
            </div>
            {imageError && (
              <p className="border border-[#4a2b3d] bg-[#1a0f15] px-3 py-2 text-[11px] text-[#ff9bb8]">
                {imageError}
              </p>
            )}
            {imageUrl && (
              <div className="overflow-hidden border border-[#2a2a2a] bg-black">
                <img
                  src={imageUrl}
                  alt={imagePrompt}
                  referrerPolicy="no-referrer"
                  className="w-full object-cover"
                />
              </div>
            )}
          </form>
        )}

        {tab === 'svg' && <SvgLayerEditor />}

        {tab === 'video' && (
          <form
            onSubmit={submitVideo}
            className="flex flex-col gap-3 text-[12px]"
            style={{ textTransform: 'none' }}
          >
            <p className="border border-[#2a2a2a] bg-[#111114] px-3 py-2 text-[11px] text-[#8a8a8a]">
              Uses gemini-omni-1.2-flash. Requires a billing-enabled API key in Settings &gt; Secrets.
            </p>
            <label htmlFor="video-file" className="text-[11px] uppercase text-[#8a8a8a]">
              Source photo (PNG, JPEG, WebP)
            </label>
            <input
              id="video-file"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handlePhotoSelect}
              className="w-full cursor-pointer border border-[#2a2a2a] bg-black p-2 text-[11px] text-[#cfcfcf] file:mr-3 file:border-0 file:bg-[#1c1c1c] file:px-2.5 file:py-1 file:text-[11px] file:uppercase file:text-[#dddddd]"
            />
            {videoPhoto && (
              <img
                src={videoPhoto.dataUrl}
                alt={videoPhoto.name}
                className="max-h-32 w-full border border-[#2a2a2a] object-cover"
              />
            )}
            <label htmlFor="video-prompt" className="text-[11px] uppercase text-[#8a8a8a]">
              Motion prompt
            </label>
            <input
              id="video-prompt"
              type="text"
              value={videoPrompt}
              onChange={(e) => setVideoPrompt(e.target.value)}
              placeholder="Slow dolly forward through soft drifting dust"
              className="border border-[#2a2a2a] bg-black px-3 py-2 text-[12px] text-[#dddddd] placeholder:text-[#555555] focus:border-[#aa88ff] focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1" role="group" aria-label="Video aspect ratio">
                {(['16:9', '9:16'] as const).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setVideoAspect(ar)}
                    className={`cursor-pointer px-3 py-1.5 text-[11px] uppercase ${
                      videoAspect === ar
                        ? 'bg-[#aa88ff] text-black'
                        : 'bg-[#1c1c1c] text-[#cfcfcf] hover:text-white'
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={videoLoading}
                className="cursor-pointer bg-[#e6e6e6] px-4 py-1.5 text-[11px] uppercase text-black hover:bg-white disabled:opacity-50"
              >
                {videoLoading ? 'Animating' : 'Animate'}
              </button>
            </div>
            {videoError && (
              <p className="border border-[#4a2b3d] bg-[#1a0f15] px-3 py-2 text-[11px] text-[#ff9bb8]">
                {videoError}
              </p>
            )}
            {videoUrl && (
              <video
                src={videoUrl}
                controls
                autoPlay
                loop
                muted
                playsInline
                className="w-full border border-[#2a2a2a] bg-black"
              />
            )}
          </form>
        )}
        {tab === 'audio' && (
          <div
            className="flex flex-col gap-5 text-[12px]"
            style={{ textTransform: 'none' }}
          >
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="audio-gain-slider"
                  className="text-[11px] uppercase text-[#cfcfcf]"
                >
                  Reactivity gain
                </label>
                <span
                  data-testid="audio-gain-value"
                  className="text-[11px] text-[#aa88ff] tabular-nums"
                >
                  {audioTuning.gain.toFixed(2)}x
                </span>
              </div>
              <input
                id="audio-gain-slider"
                type="range"
                min={0.2}
                max={3.0}
                step={0.05}
                value={audioTuning.gain}
                onChange={(e) =>
                  onChangeAudioTuning({ gain: Number(e.target.value) })
                }
                className="pf-slider"
              />
              <p className="text-[11px] leading-snug text-[#8a8a8a]">
                Scales how strongly microphone frequencies drive the particle cloud.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="audio-smoothing-slider"
                  className="text-[11px] uppercase text-[#cfcfcf]"
                >
                  Frequency smoothing
                </label>
                <span
                  data-testid="audio-smoothing-value"
                  className="text-[11px] text-[#aa88ff] tabular-nums"
                >
                  {audioTuning.smoothing.toFixed(2)}
                </span>
              </div>
              <input
                id="audio-smoothing-slider"
                type="range"
                min={0}
                max={0.95}
                step={0.01}
                value={audioTuning.smoothing}
                onChange={(e) =>
                  onChangeAudioTuning({ smoothing: Number(e.target.value) })
                }
                className="pf-slider"
              />
              <p className="text-[11px] leading-snug text-[#8a8a8a]">
                Lower values snap sharply to transients; higher values glide fluidly.
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[#2a2a2a] pt-4">
              <button
                type="button"
                onClick={onToggleMic}
                aria-pressed={micActive}
                className={`cursor-pointer border px-3 py-1.5 text-[11px] uppercase transition-colors ${
                  micActive
                    ? 'border-[#aa88ff] bg-[#120f1c] text-[#aa88ff]'
                    : 'border-[#2a2a2a] bg-[#0a0a0a] text-[#cfcfcf] hover:border-[#aa88ff] hover:text-white'
                }`}
              >
                {micActive ? 'Mic [on]' : 'Mic [off]'}
              </button>
              <button
                type="button"
                onClick={() => onChangeAudioTuning(DEFAULT_AUDIO_TUNING)}
                className="cursor-pointer border border-[#2a2a2a] bg-[#1c1c1c] px-3 py-1.5 text-[11px] uppercase text-[#cfcfcf] hover:bg-[#2c2c2c] hover:text-white"
              >
                Reset
              </button>
            </div>

            <div className="border border-[#2a2a2a] bg-[#111114] px-3 py-2.5 text-[11px] leading-relaxed text-[#8a8a8a]">
              Bass drives radial pulse and sprite scale. Mid frequencies stir curl turbulence and swirl. Treble ripples the surface and lifts lavender highlights.
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
