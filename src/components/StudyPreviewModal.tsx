import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { ParticleFlowStudy } from '../utils/particleFlowData';

interface StudyPreviewModalProps {
  study: ParticleFlowStudy | null;
  onClose: () => void;
}

export function StudyPreviewModal({ study, onClose }: StudyPreviewModalProps) {
  useEffect(() => {
    if (!study) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [study, onClose]);

  if (!study) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-6"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.88)', pointerEvents: 'auto' }}
      role="dialog"
      aria-modal="true"
      aria-label={`Study preview: ${study.titleFlat}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl border border-[#2a2a2a] bg-[#0a0a0a] text-[#dddddd]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#2a2a2a] px-5 py-3">
          <div className="flex items-center gap-3 text-[12px]">
            <span className="text-white">{study.titleFlat}</span>
            <span className="text-[#8a8a8a]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#8a8a8a]">{study.subtitleFlat}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close study preview"
            className="flex h-8 w-8 cursor-pointer items-center justify-center border border-[#2a2a2a] text-[#cfcfcf] transition-colors hover:border-[#aa88ff] hover:text-white focus-visible:outline-1 focus-visible:outline-[#aa88ff]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative w-full bg-black" style={{ aspectRatio: '16 / 9' }}>
          <video
            src={study.videoUrl}
            autoPlay
            muted
            loop
            playsInline
            controls
            preload="metadata"
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex flex-col gap-3 border-t border-[#2a2a2a] px-5 py-4 text-[12px] sm:flex-row sm:items-start sm:justify-between">
          <p className="max-w-xl text-[#dddddd]" style={{ textTransform: 'none' }}>
            {study.notes}
          </p>
          <div className="shrink-0 text-[#8a8a8a]">
            {study.tags.join(' / ')}
          </div>
        </div>
      </div>
    </div>
  );
}
