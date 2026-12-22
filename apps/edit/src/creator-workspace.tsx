import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { type DanceLook, danceLookPreviewFilter } from '@/lib/dance-look';
import type { FounderVariant } from '@/lib/founder-variant-compiler';
import type { FramingPolicy, ReframePlan } from '@/lib/smart-reframe';
import { Player, type PlayerRef } from '@remotion/player';
import {
  ChevronLeft,
  CircleDot,
  Crosshair,
  Download,
  Film,
  FolderOpen,
  Library,
  MessageSquare,
  Play,
  Plus,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { type PoseSeed, detectPoseSeeds } from './browser-subject-tracker';
import { CreatorAgentPanel } from './creator-agent-panel';
import type {
  ChatMessage,
  CreatorAgentReply,
  CreatorAgentRequest,
  ExecutorProposalView,
} from './creator-agent-panel';
import type { CreatorPreset, runCreatorPipeline } from './creator-pipeline';
import { PlanComposition } from './plan-composition';
import {
  CropPathOverlay,
  SmartReframeControls,
  type SmartReframeView,
} from './smart-reframe-controls';

type SourceView = { name: string; url: string; durationMs: number; width: number; height: number };
type CreatorResult = ReturnType<typeof runCreatorPipeline>;
type MobileSurface = 'canvas' | 'chat' | 'files' | 'tracking';

const TEMPLATES: Array<{
  id: CreatorPreset;
  title: string;
  detail: string;
  request: string;
}> = [
  {
    id: 'cleanup',
    title: 'Clean interview',
    detail: 'Remove safe silence and review filler cuts',
    request:
      'Create a clean interview master. Remove only safe silence, flag filler cuts that may change meaning, preserve cadence, and keep source audio.',
  },
  {
    id: 'variants',
    title: 'Golden quote campaign',
    detail: '9:16, square, and long-form from one quote',
    request:
      'Find the strongest source-grounded quote and propose short, square, and long-form versions. Preserve meaning and show every cut before export.',
  },
  {
    id: 'founder',
    title: 'Founder launch story',
    detail: 'Hook, product evidence, and call to action',
    request:
      'Create a founder launch story with a clear hook, product evidence, and call to action. Produce landscape and vertical variants without copying brand assets.',
  },
  {
    id: 'reframe',
    title: 'Smart Reframe · Dance Tracking',
    detail: 'Track a dancer locally in vertical, square, and landscape',
    request:
      'Make vertical, square, and landscape versions. Follow the selected person, keep the full body visible, hold through low-confidence ranges, and show the crop path before approval.',
  },
];

function currentAction(stage: string) {
  if (stage === 'intake') return 'Add source media, references, and destinations.';
  if (stage === 'planning') return 'Ask NodeAgent to propose a source-grounded direction.';
  if (stage === 'review') return 'Review exact timeline operations and approve the cut.';
  if (stage === 'execution') return 'Compare the accepted cut and choose execution.';
  return 'Export the accepted video and retain its proof.';
}

export function CreatorStart(props: {
  prompt: string;
  source: SourceView | null;
  preset: CreatorPreset;
  status: string;
  onPrompt: (value: string) => void;
  onPreset: (value: CreatorPreset) => void;
  onUpload: (file?: File) => void;
  onLoadDemo: () => void;
  onStart: () => void;
}) {
  return (
    <main className="creator-start min-h-screen bg-background">
      <header className="creator-topbar">
        <div className="creator-brand">
          <span>
            <Film className="size-4" />
          </span>
          <b>NodeVideo</b>
        </div>
        <Badge variant="outline">
          <ShieldCheck className="size-3" /> local by default
        </Badge>
        <a className="creator-atlas-link" href="/atlas">
          <Library className="size-3" /> Artifact Atlas
        </a>
        <a className="creator-atlas-link" href="/creatorbench">
          <CircleDot className="size-3" /> CreatorBench
        </a>
      </header>
      <section className="creator-start-stage">
        <div className="creator-start-copy">
          <p className="creator-intake-kicker">
            NEW PROJECT <span aria-hidden="true">/</span> VIDEO WORKSPACE
          </p>
          <h1>What are you trying to make?</h1>
          <p>Choose a workflow, add your footage, and review the cut before you export.</p>
          <div className="creator-outcome-composer">
            <label htmlFor="creator-start-request">What should this edit do?</label>
            <textarea
              id="creator-start-request"
              aria-label="Describe the video you want"
              value={props.prompt}
              onChange={(event) => props.onPrompt(event.target.value)}
              rows={3}
            />
            <div className="creator-start-actions">
              <div className="flex flex-wrap gap-2">
                <label htmlFor="creator-start-source" className="creator-file-action">
                  <Upload className="size-4" /> Add media
                  <input
                    id="creator-start-source"
                    className="sr-only"
                    type="file"
                    accept="video/*,.mov,.mp4,.webm"
                    onChange={(event) => props.onUpload(event.target.files?.[0])}
                  />
                </label>
                <Button variant="secondary" onClick={props.onLoadDemo}>
                  Use rights-cleared demo
                </Button>
              </div>
              <Button
                size="lg"
                onClick={props.onStart}
                disabled={!props.source || !props.prompt.trim()}
              >
                Start creating <Play className="size-4" />
              </Button>
            </div>
          </div>
          <div className="creator-template-row" aria-label="Creation templates">
            {TEMPLATES.map((template) => (
              <button
                type="button"
                key={template.id}
                className={props.preset === template.id ? 'is-selected' : ''}
                aria-pressed={props.preset === template.id}
                onClick={() => {
                  props.onPreset(template.id);
                  props.onPrompt(template.request);
                }}
              >
                <b>{template.title}</b>
                <span>{template.detail}</span>
              </button>
            ))}
          </div>
          <p className="creator-start-status" aria-live="polite">
            {props.source ? `${props.source.name} · ready in this browser` : props.status}
          </p>
        </div>
      </section>
    </main>
  );
}

function Timeline({
  variant,
  reframe,
  source,
  seek,
}: {
  variant?: FounderVariant;
  reframe?: ReframePlan;
  source: SourceView | null;
  seek: (seconds: number) => void;
}) {
  const duration = variant
    ? variant.rendererPlan.durationFrames / variant.rendererPlan.frameRate
    : (source?.durationMs ?? 0) / 1000;
  const ruler = (
    <div className="creator-time-ruler">
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i}>{((duration * i) / 4).toFixed(1)}s</span>
      ))}
    </div>
  );
  if (!variant)
    return (
      <div className="creator-timeline source-timeline" data-testid="artifact-timeline">
        {ruler}
        <div className="creator-track">
          <div>
            <b>Video</b>
          </div>
          <div className="creator-track-lane">
            {source ? (
              <label className="source-timeline-clip">
                {source.name}
                <input
                  aria-label="Scrub source timeline"
                  type="range"
                  min={0}
                  max={duration}
                  step={0.01}
                  defaultValue={0}
                  key={source.url}
                  onChange={(event) => seek(event.currentTarget.valueAsNumber)}
                />
              </label>
            ) : (
              <span className="timeline-empty-label">Import a video to begin</span>
            )}
          </div>
        </div>
        <div className="creator-track">
          <div>
            <b>Audio</b>
          </div>
          <div className="creator-track-lane" />
        </div>
      </div>
    );
  const { durationFrames, frameRate, tracks } = variant.rendererPlan;
  return (
    <div className="creator-timeline" data-testid="artifact-timeline">
      {ruler}
      {tracks.map((track) => (
        <div className="creator-track" key={track.id}>
          <div>
            <b>{track.role}</b>
            <span>{track.kind}</span>
          </div>
          <div className="creator-track-lane">
            {track.clips.map((clip) => {
              const left = (clip.timelineRange.startFrame / Math.max(1, durationFrames)) * 100;
              const width =
                ((clip.timelineRange.endFrameExclusive - clip.timelineRange.startFrame) /
                  Math.max(1, durationFrames)) *
                100;
              return (
                <button
                  type="button"
                  key={clip.id}
                  title={clip.id}
                  onClick={() => seek(clip.timelineRange.startFrame / frameRate)}
                  style={{ left: `${left}%`, width: `${Math.max(3, width)}%` }}
                >
                  {clip.kind}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {reframe && (
        <div className="creator-track smart-reframe-track">
          <div>
            <b>camera</b>
            <span>crop path</span>
          </div>
          <div className="creator-track-lane">
            {reframe.cropKeyframes.map((keyframe) => (
              <i
                key={keyframe.timelineFrame}
                className={
                  reframe.manualOverrides.some(
                    (item) => item.timelineFrame === keyframe.timelineFrame,
                  )
                    ? 'is-manual'
                    : ''
                }
                style={{ left: `${(keyframe.timelineFrame / Math.max(1, durationFrames)) * 100}%` }}
                title={`Crop keyframe ${keyframe.timelineFrame}`}
              />
            ))}
          </div>
        </div>
      )}
      <div className="creator-audio-route">
        <CircleDot className="size-3" /> source program · 0 dB · unmuted
      </div>
    </div>
  );
}

export function CreatorWorkspace(props: {
  source: SourceView | null;
  transcript: string;
  prompt: string;
  preset: CreatorPreset;
  result: CreatorResult | null;
  selected?: FounderVariant;
  approved: Set<string>;
  status: string;
  exportRatio: number;
  version: number;
  caseTitle: string;
  runStage: string;
  caseStatus: string;
  messages: ChatMessage[];
  caseflowReady: boolean;
  resumableRun?: { executionKey: string; phase: string; updatedAt: number };
  proposalDigest?: string;
  proposalStatus?: string;
  executorProposal?: ExecutorProposalView;
  smartReframe: SmartReframeView;
  assetUrls: Record<string, string>;
  onOpenAssistant?: () => void;
  localPreviewOnly?: boolean;
  danceLook: DanceLook;
  onDanceLook: (look: DanceLook) => void;
  renderedCropUrl?: string;
  localCropApproval?: string;
  onApproveLocalCrop?: (aspect: string) => void;
  onExportLocalCrop?: () => void;
  onDownloadLocalReceipt?: () => void;
  onUpload: (file?: File) => void;
  onLoadDemo: () => void;
  onPreset: (preset: CreatorPreset) => void;
  onPrompt: (prompt: string) => void;
  onTranscript: (transcript: string) => void;
  onAgentSend: (message: string, request: CreatorAgentRequest) => Promise<CreatorAgentReply>;
  onAgentResume: () => Promise<CreatorAgentReply>;
  onSelectVariant: (id: string) => void;
  onApprove: () => void;
  onReject: () => void;
  onRestore: () => void;
  onExport: () => void;
  onDownloadPlan: () => void;
  onDownloadReceipt: () => void;
  onApproveExecutor: () => void;
  onDeclineExecutor: () => void;
  onUseLocalExecutor: () => void;
  onAnalyzeSubjects: (seeds?: PoseSeed[]) => void;
  onSelectSubject: (id: string) => void;
  onReframePolicy: (policy: FramingPolicy) => void;
  onReframeMotion: (motion: ReframePlan['intent']['motionPreset']) => void;
  onPlanReframe: () => void;
  onManualCrop: (
    aspectRatio: string,
    box: { x: number; y: number; width: number; height: number },
    frame: number,
  ) => void;
}) {
  const [mobileSurface, setMobileSurface] = useState<MobileSurface>('canvas');
  useEffect(() => {
    if (props.localPreviewOnly && props.source?.url) {
      setMobileSurface('tracking');
      setInspector('tracking');
    }
  }, [props.localPreviewOnly, props.source?.url]);
  const [inspector, setInspector] = useState<'tracking' | 'chat' | null>(
    props.preset === 'reframe' ? 'tracking' : null,
  );
  const [editingCrop, setEditingCrop] = useState(false);
  const [cropRatio, setCropRatio] = useState('9:16');
  const [originalPreviewVariant, setOriginalPreviewVariant] = useState<FounderVariant>();
  const [editFrame, setEditFrame] = useState(0);
  const [showSourceAfterRender, setShowSourceAfterRender] = useState(false);
  const compareTime = useRef(0);
  useEffect(() => {
    if (props.renderedCropUrl) {
      setShowSourceAfterRender(false);
      compareTime.current = 0;
    }
  }, [props.renderedCropUrl]);
  const [previewPosition, setPreviewPosition] = useState<{ url?: string; frame: number }>();
  const [poseSeeds, setPoseSeeds] = useState<PoseSeed[]>([]);
  const [seedSelection, setSeedSelection] = useState<number[]>([]);
  const [seedStatus, setSeedStatus] = useState('');
  const [findingSeeds, setFindingSeeds] = useState(false);
  const seedGeneration = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset annotations on a new source URL.
  useEffect(() => {
    seedGeneration.current += 1;
    setPoseSeeds([]);
    setSeedSelection([]);
    setSeedStatus('');
    setFindingSeeds(false);
  }, [props.source?.url]);

  const reframeVideoRef = useRef<HTMLVideoElement>(null);
  const player = useRef<PlayerRef>(null);
  const findDancersHere = async () => {
    const video = reframeVideoRef.current;
    if (!video || !props.source || video.src !== new URL(props.source.url, location.href).href)
      return;
    const generation = ++seedGeneration.current;
    setFindingSeeds(true);
    setPoseSeeds([]);
    setSeedSelection([]);
    setSeedStatus('');
    try {
      const found = await detectPoseSeeds(video);
      if (generation !== seedGeneration.current) return;
      setPoseSeeds(found);
      setSeedStatus(
        found.length
          ? 'Tap one or two boxes in the video.'
          : 'Nobody detected here. Scrub to a clearer frame and try again.',
      );
    } catch (error) {
      if (generation === seedGeneration.current)
        setSeedStatus(error instanceof Error ? error.message : 'Could not detect dancers here.');
    } finally {
      if (generation === seedGeneration.current) setFindingSeeds(false);
    }
  };
  const seek = (seconds: number) => {
    if (reframeVideoRef.current) {
      reframeVideoRef.current.currentTime = seconds;
      if (editingCrop) setEditFrame(Math.round(seconds * 30));
    } else if (props.selected) {
      player.current?.seekTo(
        Math.min(
          props.selected.rendererPlan.durationFrames - 1,
          Math.round(seconds * props.selected.rendererPlan.frameRate),
        ),
      );
    }
  };
  const openPanel = (panel: 'tracking' | 'chat') => {
    if (panel === 'tracking') {
      const template = TEMPLATES.find((item) => item.id === 'reframe');
      if (props.preset !== 'reframe' && template) {
        props.onPreset(template.id);
        props.onPrompt(template.request);
      }
    } else props.onOpenAssistant?.();
    setInspector((current) => (current === panel ? null : panel));
    setMobileSurface((current) => (current === panel ? 'canvas' : panel));
  };
  const canonical = props.approved.has(props.selected?.id ?? '');
  const selectedReframe = props.smartReframe.plans.find(
    (plan) => plan.intent.aspectRatio === props.selected?.output.aspectRatio,
  );
  const canCompare = Boolean(props.selected && selectedReframe && props.source);
  const showOriginal = canCompare && originalPreviewVariant === props.selected;
  const activeReframe =
    selectedReframe ??
    props.smartReframe.plans.find((plan) => plan.intent.aspectRatio === cropRatio) ??
    props.smartReframe.plans[0];

  const localExportReady = Boolean(
    activeReframe && props.localCropApproval === activeReframe.intent.aspectRatio,
  );

  return (
    <main
      className="creator-shell bg-background"
      data-testid="creator-workspace"
      data-project-version={props.version}
    >
      <header className="creator-topbar">
        <div className="creator-brand">
          <span>
            <Film className="size-4" />
          </span>
          <b>NodeVideo</b>
        </div>
        <div className="creator-topbar-context">
          <span>{props.caseTitle}</span>
          <Badge variant="outline">v{props.version}</Badge>
        </div>
        <div className="creator-editor-actions">
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={inspector === 'tracking'}
            onClick={() => openPanel('tracking')}
          >
            <Crosshair className="size-4" /> Tracking
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={props.localPreviewOnly}
            aria-pressed={inspector === 'chat'}
            onClick={() => openPanel('chat')}
          >
            <MessageSquare className="size-4" /> Assistant
          </Button>
          <Button
            size="sm"
            disabled={(!canonical && !localExportReady) || props.exportRatio > 0}
            title={!canonical && !localExportReady ? 'Approve a cut before exporting' : undefined}
            onClick={localExportReady ? props.onExportLocalCrop : props.onExport}
          >
            <Download className="size-4" /> {props.exportRatio > 0 ? 'Exporting…' : 'Export'}
          </Button>
        </div>
      </header>

      <div
        className={`creator-workspace-grid mobile-${mobileSurface} inspector-${inspector ?? 'closed'}`}
      >
        <aside
          className="creator-project-rail"
          aria-label="Project and files"
          data-testid="project-files"
        >
          <div>
            <p className="creator-eyebrow">Project</p>
            <h1>{props.caseTitle}</h1>
            <p>
              {props.caseflowReady ? props.caseStatus : 'Local workspace'} · version {props.version}
            </p>
          </div>
          <section className="creator-source-vault">
            <p className="creator-eyebrow">Source</p>
            {props.source ? (
              <div>
                <Film className="size-4" />
                <span>
                  <b>{props.source.name}</b>
                  <small>
                    {(props.source.durationMs / 1000).toFixed(1)}s · {props.source.width}×
                    {props.source.height} · local
                  </small>
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                <p>No source attached.</p>
                <Button size="sm" variant="secondary" onClick={props.onLoadDemo}>
                  Use rights-cleared demo
                </Button>
              </div>
            )}
            <label htmlFor="creator-source">
              <Plus className="size-3" /> {props.source ? 'Replace source' : 'Add footage'}
              <input
                id="creator-source"
                className="sr-only"
                type="file"
                accept="video/*,.mov,.mp4,.webm"
                onChange={(event) => props.onUpload(event.target.files?.[0])}
              />
            </label>
          </section>
        </aside>

        <section
          className={`creator-artifact-stage ${props.preset === 'reframe' ? 'has-smart-reframe' : ''}`}
          aria-label="Artifact stage"
        >
          <div className="creator-artifact-header">
            <div>
              <p className="creator-eyebrow creator-artifact-eyebrow">Preview</p>
              <h2>
                {props.renderedCropUrl
                  ? showSourceAfterRender
                    ? 'Original footage'
                    : 'Rendered dance video'
                  : (props.selected?.title ??
                    (props.source ? 'Original footage' : 'No footage yet'))}
              </h2>
              <span>
                {props.renderedCropUrl
                  ? showSourceAfterRender
                    ? 'Unmodified source'
                    : 'Local MP4 · audio preserved when present'
                  : props.selected
                    ? canonical
                      ? `Accepted · v${props.version}`
                      : 'Draft · not applied'
                    : props.source
                      ? 'Source is unchanged'
                      : 'Import a clip to get started'}
              </span>
            </div>
            <div className="creator-variant-switcher" role="tablist" aria-label="Video variants">
              {props.result?.variants.map((variant) => (
                <button
                  aria-label={`${variant.output.aspectRatio} · ${variant.title}`}
                  type="button"
                  role="tab"
                  aria-selected={variant.id === props.selected?.id}
                  key={variant.id}
                  onClick={() => props.onSelectVariant(variant.id)}
                >
                  {variant.output.aspectRatio}
                  <small>{variant.title}</small>
                </button>
              )) ?? (
                <Badge variant="outline">
                  {activeReframe ? activeReframe.intent.aspectRatio : 'No variants yet'}
                </Badge>
              )}
            </div>
          </div>
          <div className="creator-video-canvas" data-testid="video-canvas">
            {props.renderedCropUrl && !editingCrop && !showSourceAfterRender ? (
              // biome-ignore lint/a11y/useMediaCaption: User-supplied dance audio has no verified captions.
              <video
                aria-label="Rendered dance video"
                className="creator-original-source"
                ref={reframeVideoRef}
                src={props.renderedCropUrl}
                onLoadedMetadata={(event) => {
                  event.currentTarget.currentTime = Math.min(
                    compareTime.current,
                    Math.max(0, event.currentTarget.duration - 0.001),
                  );
                }}
                controls
                playsInline
              />
            ) : props.source && props.selected && !editingCrop && !showOriginal ? (
              <Player
                ref={player}
                component={PlanComposition}
                inputProps={{ plan: props.selected.rendererPlan, assetUrls: props.assetUrls }}
                durationInFrames={props.selected.rendererPlan.durationFrames}
                compositionWidth={props.selected.rendererPlan.canvas.width}
                compositionHeight={props.selected.rendererPlan.canvas.height}
                fps={props.selected.rendererPlan.frameRate}
                controls
                acknowledgeRemotionLicense
                style={{ width: '100%', height: '100%' }}
              />
            ) : props.source && props.preset === 'reframe' ? (
              <div
                className="smart-reframe-source-preview"
                style={{
                  width: `min(100%, calc(100cqh * ${props.source.width / props.source.height}))`,
                  height: 'auto',
                  aspectRatio: `${props.source.width} / ${props.source.height}`,
                }}
              >
                <video
                  aria-label={showOriginal ? 'Original source preview' : 'Crop path source preview'}
                  ref={reframeVideoRef}
                  src={props.source.url}
                  onLoadedMetadata={(event) => {
                    if (showSourceAfterRender)
                      event.currentTarget.currentTime = Math.min(
                        compareTime.current,
                        Math.max(0, event.currentTarget.duration - 0.001),
                      );
                  }}
                  onPlay={() => {
                    setPoseSeeds([]);
                    setSeedSelection([]);
                  }}
                  onSeeked={(event) => {
                    if (
                      poseSeeds[0] &&
                      Math.abs(event.currentTarget.currentTime * 30 - poseSeeds[0].timelineFrame) >
                        0.55
                    ) {
                      setPoseSeeds([]);
                      setSeedSelection([]);
                      setSeedStatus('New frame selected. Find dancers here to pick fresh boxes.');
                    }
                  }}
                  style={{
                    filter:
                      !showOriginal && !showSourceAfterRender
                        ? danceLookPreviewFilter(props.danceLook)
                        : undefined,
                  }}
                  controls
                  muted
                  playsInline
                  onTimeUpdate={(event) => {
                    if (editingCrop) return;
                    setPreviewPosition({
                      url: props.source?.url,
                      frame: Math.round(event.currentTarget.currentTime * 30),
                    });
                  }}
                />
                {!editingCrop &&
                  props.smartReframe.status !== 'analyzing' &&
                  poseSeeds.map((seed, index) => {
                    const box = seed.criticalRegionBox;
                    const chosen = seedSelection.includes(index);
                    return (
                      <button
                        key={`${seed.timelineFrame}:${index}`}
                        type="button"
                        aria-label={`Select dancer ${index + 1} on video`}
                        aria-pressed={chosen}
                        disabled={!chosen && seedSelection.length >= 2}
                        className={`dance-seed-box ${chosen ? 'is-selected' : ''}`}
                        style={{
                          left: `${box.x * 100}%`,
                          top: `${box.y * 100}%`,
                          width: `${box.width * 100}%`,
                          height: `${box.height * 100}%`,
                        }}
                        onClick={() =>
                          setSeedSelection((current) =>
                            current.includes(index)
                              ? current.filter((value) => value !== index)
                              : current.length < 2
                                ? [...current, index]
                                : current,
                          )
                        }
                      >
                        <span>
                          {chosen ? '✓ ' : ''}
                          {index + 1}
                        </span>
                      </button>
                    );
                  })}
                <CropPathOverlay
                  plan={
                    showOriginal || showSourceAfterRender || poseSeeds.length
                      ? undefined
                      : activeReframe
                  }
                  frame={
                    editingCrop
                      ? editFrame
                      : previewPosition?.url === props.source.url
                        ? previewPosition.frame
                        : 0
                  }
                  editable={editingCrop}
                  onCommit={(box, frame) =>
                    props.onManualCrop(activeReframe?.intent.aspectRatio ?? '9:16', box, frame)
                  }
                />
                {editingCrop && activeReframe && (
                  <label className="smart-crop-scrubber">
                    <span>Crop keyframe · frame {editFrame}</span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(
                        0,
                        (props.selected?.rendererPlan.durationFrames ??
                          Math.round((props.source?.durationMs ?? 1) * 0.03)) - 1,
                      )}
                      value={editFrame}
                      onChange={(event) => {
                        const frame = Number(event.target.value);
                        setEditFrame(frame);
                        if (reframeVideoRef.current)
                          reframeVideoRef.current.currentTime = frame / 30;
                      }}
                    />
                  </label>
                )}
              </div>
            ) : props.source ? (
              <video
                className="creator-original-source"
                ref={reframeVideoRef}
                aria-label="Original footage preview"
                src={props.source.url}
                controls
                muted
                playsInline
              />
            ) : (
              <div className="creator-canvas-empty">
                <Play className="size-7" />
                <h3>Import a video to start editing</h3>
                {props.localPreviewOnly && <p>Local editing · your video stays in this browser</p>}
                <label className="creator-mobile-file-picker">
                  Choose video from Photos or Files
                  <input
                    aria-label="Choose video from Photos or Files"
                    type="file"
                    accept="video/*,.mov,.mp4,.webm"
                    onChange={(event) => props.onUpload(event.target.files?.[0])}
                  />
                </label>
                <output aria-live="polite">{props.status}</output>
                <Button size="sm" variant="ghost" onClick={props.onLoadDemo}>
                  Try a demo clip
                </Button>
              </div>
            )}
          </div>
        </section>
        <section className="creator-timeline-dock" aria-label="Timeline">
          <div className="creator-desktop-timeline-title">
            <b>Timeline</b>
            <small>
              {props.selected
                ? 'Select a clip to jump to its start'
                : props.source
                  ? 'Source preview'
                  : 'No media'}
            </small>
          </div>
          <Timeline
            variant={props.selected}
            reframe={selectedReframe}
            source={props.source}
            seek={seek}
          />
        </section>
        <aside className="creator-tracking-rail" aria-label="Tracking inspector">
          <Button
            className="editor-mobile-back"
            size="sm"
            variant="ghost"
            onClick={() => {
              setMobileSurface('canvas');
              setInspector(null);
            }}
          >
            <ChevronLeft className="size-4" /> Back to preview
          </Button>
          {props.preset === 'reframe' && (
            <SmartReframeControls
              view={props.smartReframe}
              selectedAspectRatio={activeReframe?.intent.aspectRatio}
              onPreviewAspect={(aspect) => {
                const output = props.result?.variants.find(
                  (variant) => variant.output.aspectRatio === aspect,
                );
                if (output) props.onSelectVariant(output.id);
                setCropRatio(aspect);
              }}
              danceLook={props.danceLook}
              onDanceLook={props.onDanceLook}
              rendered={Boolean(props.renderedCropUrl)}
              showingSourceAfterRender={showSourceAfterRender}
              onToggleRendered={() => {
                compareTime.current = reframeVideoRef.current?.currentTime ?? 0;
                setShowSourceAfterRender((value) => !value);
              }}
              onApproveLocalCrop={props.onApproveLocalCrop}
              localCropApproval={props.localCropApproval}
              onDownloadLocalReceipt={props.onDownloadLocalReceipt}
              editingCrop={editingCrop}
              hasSource={Boolean(props.source)}
              canCompare={canCompare}
              showOriginal={showOriginal}
              onToggleOriginal={() =>
                setOriginalPreviewVariant(showOriginal ? undefined : props.selected)
              }
              seedControls={
                props.source && !props.selected && !props.renderedCropUrl ? (
                  <div className="dance-seed-actions">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={findingSeeds || props.smartReframe.status === 'analyzing'}
                      onClick={() => void findDancersHere()}
                    >
                      {findingSeeds ? 'Finding dancers…' : 'Find dancers in this frame'}
                    </Button>
                    <Button
                      size="sm"
                      disabled={!seedSelection.length || props.smartReframe.status === 'analyzing'}
                      onClick={() => {
                        const selected = seedSelection.map((index) => poseSeeds[index]);
                        setPoseSeeds([]);
                        setSeedSelection([]);
                        setSeedStatus('');
                        props.onAnalyzeSubjects(selected);
                      }}
                    >
                      Track {seedSelection.length || ''}{' '}
                      {seedSelection.length === 1 ? 'dancer' : 'dancers'}
                    </Button>
                    <small aria-live="polite">
                      {props.smartReframe.status === 'analyzing'
                        ? `Tracking ${Math.round(props.smartReframe.progress * 100)}%`
                        : seedStatus || 'Scrub to a frame where both dancers are visible.'}
                    </small>
                  </div>
                ) : undefined
              }
              onAnalyze={() => props.onAnalyzeSubjects()}
              onSelectTrack={props.onSelectSubject}
              onPolicy={props.onReframePolicy}
              onMotion={props.onReframeMotion}
              onPlan={props.onPlanReframe}
              onToggleEdit={() => setEditingCrop((current) => !current)}
            />
          )}
          <output className="creator-tracking-status">{props.status}</output>
          {props.localPreviewOnly && (
            <p>Local editing is available. Cloud Assistant isn’t connected.</p>
          )}
        </aside>
        <div className="creator-agent-rail">
          <CreatorAgentPanel
            sourceName={props.source?.name}
            selected={props.selected}
            result={props.result}
            approved={props.approved}
            preset={props.preset}
            suggestedPrompt={props.prompt}
            transcript={props.transcript}
            exportRatio={props.exportRatio}
            messages={props.messages}
            caseflowReady={props.caseflowReady}
            currentAction={props.status || currentAction(props.runStage)}
            resumableRun={props.resumableRun}
            runStatus={`${props.caseStatus} · ${props.runStage}`}
            proposalDigest={props.proposalDigest}
            proposalStatus={props.proposalStatus}
            executorProposal={props.executorProposal}
            onPreset={props.onPreset}
            onTranscript={props.onTranscript}
            onSend={props.onAgentSend}
            onResume={props.onAgentResume}
            onApprove={props.onApprove}
            onReject={props.onReject}
            onRestore={props.onRestore}
            onExport={props.onExport}
            onDownloadPlan={props.onDownloadPlan}
            onDownloadReceipt={props.onDownloadReceipt}
            onApproveExecutor={props.onApproveExecutor}
            onDeclineExecutor={props.onDeclineExecutor}
            onUseLocalExecutor={props.onUseLocalExecutor}
          />
        </div>
      </div>

      <nav className="creator-mobile-nav" aria-label="Creator workspace surfaces">
        {(
          [
            ['canvas', Film],
            ['files', FolderOpen],
            ['tracking', Crosshair],
          ] as const
        ).map(([surface, Icon]) => (
          <button
            type="button"
            className={mobileSurface === surface ? 'is-current' : ''}
            aria-pressed={mobileSurface === surface}
            onClick={() => {
              if (surface === 'tracking') {
                if (props.preset !== 'reframe') props.onPreset('reframe');
                setMobileSurface('tracking');
                setInspector('tracking');
              } else {
                setMobileSurface(surface);
                setInspector(null);
              }
            }}
            key={surface}
          >
            <Icon className="size-4" />
            {surface === 'tracking' ? 'Dancers' : surface[0].toUpperCase() + surface.slice(1)}
          </button>
        ))}
      </nav>
    </main>
  );
}
