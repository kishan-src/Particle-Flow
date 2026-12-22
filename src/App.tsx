import { useEffect, useMemo, useRef, useState } from 'react';
import { ParticleFlowBrand } from './components/ParticleFlowBrand';
import { FrequencyVisualizer } from './components/FrequencyVisualizer';
import { LabDrawer } from './components/LabDrawer';
import { StudyPreviewModal } from './components/StudyPreviewModal';
import { mountParticleFlowScene, type ParticleFlowSceneHandle } from './engine/particleFlowScene';
import {
  PARTICLE_FLOW_TAGS,
  CONNECT_LINKS,
  EXPLORING_ITEMS,
  type ParticleFlowStudy,
  type ParticleFlowTag,
} from './utils/particleFlowData';
import {
  DEFAULT_AUDIO_TUNING,
  clampAudioTuning,
  type AudioTuning,
} from './utils/audioBands';
import { filterStudies, formatCounter } from './utils/particleFlowMath';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneHandleRef = useRef<ParticleFlowSceneHandle | null>(null);
  const [activeTag, setActiveTag] = useState<ParticleFlowTag>('All');
  const [selectedStudy, setSelectedStudy] = useState<ParticleFlowStudy | null>(null);
  const [labOpen, setLabOpen] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [audioTuning, setAudioTuning] =
    useState<AudioTuning>(DEFAULT_AUDIO_TUNING);

  const visibleStudies = useMemo(() => filterStudies(activeTag), [activeTag]);
  const counterText = useMemo(
    () => formatCounter(activeTag, visibleStudies.length),
    [activeTag, visibleStudies.length],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handle = mountParticleFlowScene(canvas);
    sceneHandleRef.current = handle;
    return () => {
      sceneHandleRef.current = null;
      handle.dispose();
    };
  }, []);

  const handleToggleMic = async () => {
    const handle = sceneHandleRef.current;
    if (!handle) return;
    setMicError(null);
    try {
      const next = await handle.toggleAudio();
      setMicActive(next);
    } catch (err) {
      setMicActive(false);
      setMicError(
        err instanceof Error
          ? err.message
          : 'Microphone access was denied or unavailable.',
      );
    }
  };

  const handleAudioTuningChange = (next: Partial<AudioTuning>) => {
    const clamped = clampAudioTuning({ ...audioTuning, ...next });
    setAudioTuning(clamped);
    sceneHandleRef.current?.setAudioTuning(clamped);
  };

  return (
    <main className="relative h-full w-full overflow-hidden bg-black">
      <canvas
        id="bg"
        ref={canvasRef}
        className="pf-canvas"
        data-testid="pf-canvas"
        aria-hidden="true"
      />

      <div className="pf-ui">
        <ParticleFlowBrand />

        <div
          className="pf-counter pf-blend"
          data-testid="pf-counter"
          aria-label={`Archive count ${counterText}`}
        >
          {counterText}
        </div>

        <nav className="pf-tags" aria-label="Filter studies by category">
          {PARTICLE_FLOW_TAGS.map((tag) => {
            const active = activeTag === tag;
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveTag(tag)}
                className={`pf-chip ${active ? 'pf-chip-active' : ''}`}
              >
                {tag}
              </button>
            );
          })}
        </nav>

        <section
          className="pf-list pf-scrollbar-hide"
          aria-label="Motion studies"
        >
          {visibleStudies.length > 0 &&
            visibleStudies.map((study) => (
              <article key={study.id} className="pf-card">
                <button
                  type="button"
                  onClick={() => setSelectedStudy(study)}
                  className="pf-card-button"
                  aria-label={`Open study ${study.titleFlat}`}
                >
                  <div className="pf-thumb">
                    <video
                      src={study.videoUrl}
                      autoPlay
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      onLoadedMetadata={(e) => {
                        e.currentTarget.muted = true;
                        e.currentTarget.play().catch(() => {});
                      }}
                    />
                  </div>
                  <div className="pf-meta">
                    <div className="pf-meta-left">{study.titleLines}</div>
                    <div className="pf-meta-right">{study.subtitleLines}</div>
                  </div>
                </button>
              </article>
            ))}
        </section>

        <aside className="pf-about pf-blend" aria-label="Studio information">
          <div className="pf-about-block">
            <h2>[info]</h2>
            <p>
              Studies are published as they are built and may not run on every
              device.
            </p>
          </div>

          <div className="pf-about-block">
            <h2>[aims]</h2>
            <p>
              An open logbook of real-time rendering research: surfaces, fluids,
              fields, and the little tools we build to shape them.
            </p>
            <p>
              It is here to keep the work in view and to give each new project a
              place to grow.
            </p>
          </div>

          <div className="pf-about-block">
            <h2>[exploring]</h2>
            <ul>
              {EXPLORING_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="pf-about-block">
            <h2>[connect]</h2>
            {CONNECT_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                onClick={(e) => {
                  if (link.href === '#particle-flow-index') {
                    e.preventDefault();
                    setActiveTag('All');
                  }
                }}
              >
                {link.label}
              </a>
            ))}
          </div>
        </aside>

        <FrequencyVisualizer
          active={micActive}
          sceneHandleRef={sceneHandleRef}
        />

        {micError && (
          <div className="pf-mic-error" role="alert">
            {micError}
          </div>
        )}

        <div className="pf-corner-controls">
          <button
            type="button"
            className={`pf-control-btn ${micActive ? 'pf-control-btn-active' : ''}`}
            aria-pressed={micActive}
            onClick={handleToggleMic}
          >
            {micActive ? 'Mic [on]' : 'Mic [off]'}
          </button>

          <button
            type="button"
            className="pf-control-btn"
            aria-expanded={labOpen}
            onClick={() => setLabOpen((prev) => !prev)}
          >
            {labOpen ? 'Lab [-]' : 'Lab [+]'}
          </button>
        </div>

        <LabDrawer
          open={labOpen}
          onClose={() => setLabOpen(false)}
          audioTuning={audioTuning}
          onChangeAudioTuning={handleAudioTuningChange}
          micActive={micActive}
          onToggleMic={handleToggleMic}
        />
      </div>

      <StudyPreviewModal
        study={selectedStudy}
        onClose={() => setSelectedStudy(null)}
      />
    </main>
  );
}
