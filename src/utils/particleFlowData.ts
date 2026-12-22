export const PARTICLE_FLOW_TAGS = [
  'All',
  'Light',
  'Physics',
  'Fluids',
  'Grid',
  'Audio',
  'Volumes',
  'Particles',
  'Capture',
  'Render',
] as const;

export type ParticleFlowTag = (typeof PARTICLE_FLOW_TAGS)[number];

export interface ParticleFlowStudy {
  id: string;
  titleLines: string;
  subtitleLines: string;
  titleFlat: string;
  subtitleFlat: string;
  videoUrl: string;
  tags: Exclude<ParticleFlowTag, 'All'>[];
  notes: string;
}

export const PARTICLE_FLOW_STUDIES: readonly ParticleFlowStudy[] = [];

export const DEFAULT_ARCHIVE_COUNT = 0;

export const EXPLORING_ITEMS = [
  'Signed surfaces',
  'Cursor turbulence',
  'Compute passes',
  'Type in 3D space',
] as const;

export const CONNECT_LINKS = [
  { label: 'Index -> Particle Flow', href: '#particle-flow-index' },
  { label: 'Mail -> hello@particleflow.dev', href: 'mailto:hello@particleflow.dev' },
] as const;
