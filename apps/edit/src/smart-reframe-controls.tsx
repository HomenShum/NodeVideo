import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DANCE_LOOKS, type DanceLook } from '@/lib/dance-look';
import type { FramingPolicy, ReframeCritic, ReframePlan, SubjectTrack } from '@/lib/smart-reframe';
import { Crosshair, ScanSearch, ShieldCheck } from 'lucide-react';
import type { ReactNode, PointerEvent as ReactPointerEvent } from 'react';

export type SmartReframeView = {
  tracks: SubjectTrack[];
  selectedTrackIds: string[];
  plans: ReframePlan[];
  critics: Record<string, ReframeCritic>;
  status: 'idle' | 'analyzing' | 'ready' | 'no-subject' | 'planned' | 'failed';
  progress: number;
  policy: FramingPolicy;
  motionPreset: ReframePlan['intent']['motionPreset'];
};

export function SmartReframeControls(props: {
  view: SmartReframeView;
  selectedAspectRatio?: string;
  danceLook: DanceLook;
  onDanceLook: (look: DanceLook) => void;
  rendered: boolean;
  showingSourceAfterRender: boolean;
  onToggleRendered: () => void;
  onPreviewAspect: (aspect: string) => void;
  onApproveLocalCrop?: (aspect: string) => void;
  localCropApproval?: string;
  onDownloadLocalReceipt?: () => void;
  editingCrop: boolean;
  hasSource: boolean;
  canCompare: boolean;
  showOriginal: boolean;
  onToggleOriginal: () => void;
  onAnalyze: () => void;
  seedControls?: ReactNode;
  onSelectTrack: (id: string) => void;
  onPolicy: (value: FramingPolicy) => void;
  onMotion: (value: ReframePlan['intent']['motionPreset']) => void;
  onPlan: () => void;
  onToggleEdit: () => void;
}) {
  const selectedPlan =
    props.view.plans.find((plan) => plan.intent.aspectRatio === props.selectedAspectRatio) ??
    props.view.plans[0];
  const critic = selectedPlan ? props.view.critics[selectedPlan.id] : undefined;
  return (
    <section className="smart-reframe-bar" aria-label="Smart Reframe controls">
      <div className="smart-reframe-title">
        <span>
          <Crosshair className="size-3.5" /> Dance Tracking
        </span>
        <small>On-device pose tracking · 30 fps timeline</small>
        {props.hasSource && !props.view.tracks.length && (
          <p className="dance-first-step">Step 1 · Find your dancers, then select up to two.</p>
        )}
        {!!props.view.tracks.length && (
          <p className="dance-first-step">
            Step 2 · Tap both dancer thumbnails to select them ({props.view.selectedTrackIds.length}
            /2).
          </p>
        )}
      </div>
      {props.seedControls}
      <div className="smart-reframe-actions">
        <div className="smart-reframe-subjects" aria-label="Detected subjects">
          {props.view.tracks.map((track, index) => (
            <button
              type="button"
              className={props.view.selectedTrackIds.includes(track.id) ? 'is-selected' : ''}
              aria-pressed={props.view.selectedTrackIds.includes(track.id)}
              disabled={
                props.view.selectedTrackIds.length === 2 &&
                !props.view.selectedTrackIds.includes(track.id)
              }
              onClick={() => props.onSelectTrack(track.id)}
              key={track.id}
            >
              {track.selectionPreview && (
                <img src={track.selectionPreview} alt="" width={30} height={40} />
              )}
              Person {index + 1}
              <small>{Math.round(track.identityContinuity * 100)}% continuity</small>
            </button>
          ))}
          {!props.seedControls && !props.view.tracks.length && (
            <Button
              size="sm"
              variant="secondary"
              onClick={props.onAnalyze}
              disabled={!props.hasSource || props.view.status === 'analyzing'}
            >
              <ScanSearch className="size-3.5" />
              {props.view.status === 'analyzing'
                ? `Analyzing ${Math.round(props.view.progress * 100)}%`
                : 'Detect subjects locally'}
            </Button>
          )}
        </div>
        <Select
          value={props.view.policy}
          onValueChange={(value) => props.onPolicy(value as FramingPolicy)}
        >
          <SelectTrigger aria-label="Framing policy" className="tracking-setting h-8 text-xs">
            <span className="tracking-setting-label" aria-hidden="true">
              Frame
            </span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="full-body-safe">Full-body safe</SelectItem>
            <SelectItem value="performance-dynamic">Performance dynamic</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={props.view.motionPreset}
          onValueChange={(value) => props.onMotion(value as ReframePlan['intent']['motionPreset'])}
        >
          <SelectTrigger aria-label="Crop motion" className="tracking-setting h-8 text-xs">
            <span className="tracking-setting-label" aria-hidden="true">
              Motion
            </span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="stable">Stable</SelectItem>
            <SelectItem value="smooth">Smooth</SelectItem>
            <SelectItem value="responsive">Responsive</SelectItem>
            <SelectItem value="cinematic">Cinematic</SelectItem>
            <SelectItem value="full-body-safe">Dance smooth</SelectItem>
          </SelectContent>
        </Select>
        <Button size="sm" onClick={props.onPlan} disabled={!props.view.selectedTrackIds.length}>
          Generate crop path
        </Button>
        {selectedPlan && (
          <Select value={selectedPlan.intent.aspectRatio} onValueChange={props.onPreviewAspect}>
            <SelectTrigger
              aria-label="Preview crop aspect ratio"
              className="tracking-setting h-8 text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {props.view.plans.map((plan) => (
                <SelectItem key={plan.id} value={plan.intent.aspectRatio}>
                  {plan.intent.aspectRatio}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {selectedPlan && (
          <Button
            size="sm"
            variant={props.editingCrop ? 'secondary' : 'outline'}
            onClick={props.onToggleEdit}
          >
            Edit crop path
          </Button>
        )}
        {props.canCompare && !props.editingCrop && (
          <Button size="sm" variant="outline" onClick={props.onToggleOriginal}>
            {props.showOriginal ? 'Show tracked preview' : 'Show original'}
          </Button>
        )}
        {critic && (
          <Badge variant={critic.verdict === 'pass' ? 'secondary' : 'outline'}>
            <ShieldCheck className="size-3" /> Coverage{' '}
            {Math.round(critic.criticalRegionCoverage * 100)}% ·{' '}
            {critic.verdict === 'pass' && !critic.clippedMoments.length ? 'Pass' : 'Review crop'}
          </Badge>
        )}
      </div>
      {props.hasSource && (
        <div className="dance-look-picker" aria-label="Dance studio looks">
          <b>Studio look</b>
          <div className="dance-look-options">
            {(Object.keys(DANCE_LOOKS) as DanceLook[]).map((look) => (
              <Button
                key={look}
                size="sm"
                variant={props.danceLook === look ? 'secondary' : 'outline'}
                aria-pressed={props.danceLook === look}
                onClick={() => props.onDanceLook(look)}
              >
                {DANCE_LOOKS[look].label}
              </Button>
            ))}
          </div>
          <small>
            Whole-frame light and color, not facial retouching. Live preview is approximate; the
            exported file uses the exact filters.
          </small>
        </div>
      )}
      {props.rendered && (
        <Button size="sm" variant="outline" onClick={props.onToggleRendered}>
          {props.showingSourceAfterRender ? 'Watch rendered video' : 'Compare original source'}
        </Button>
      )}
      {selectedPlan && critic && props.onApproveLocalCrop && (
        <Button
          size="sm"
          disabled={
            Boolean(critic.clippedMoments.length) ||
            props.localCropApproval === selectedPlan.intent.aspectRatio
          }
          onClick={() => props.onApproveLocalCrop?.(selectedPlan.intent.aspectRatio)}
        >
          {props.localCropApproval === selectedPlan.intent.aspectRatio
            ? 'Crop approved locally'
            : 'Approve crop for local export'}
        </Button>
      )}
      {props.onDownloadLocalReceipt && (
        <Button size="sm" variant="outline" onClick={props.onDownloadLocalReceipt}>
          Download export receipt
        </Button>
      )}
      {props.view.selectedTrackIds.length === 2 && selectedPlan && critic?.clippedMoments.length ? (
        <p role="alert">
          This crop would cut off a dancer. Use a wider version or adjust the crop before export.
        </p>
      ) : null}
      {!!selectedPlan?.trackingLossRanges.length && (
        <p aria-live="polite">
          Tracking gaps found. Check crossings and moments when a dancer leaves the frame.
        </p>
      )}
      <output className="smart-reframe-guidance">
        {props.rendered
          ? 'Watch the finished local video and compare it to your original.'
          : !props.hasSource
            ? 'Add an existing video to start.'
            : props.view.status === 'no-subject'
              ? 'No stable person found. Keep the original or try a clearer clip.'
              : props.view.status === 'failed'
                ? 'Tracking failed. Try again or keep the original.'
                : props.view.tracks.length > 1 && !props.view.selectedTrackIds.length
                  ? 'Multiple people found. Choose one or two dancers before generating a crop.'
                  : critic && (critic.verdict !== 'pass' || critic.clippedMoments.length > 0)
                    ? 'Check for lost tracking or cut-off movement before exporting.'
                    : selectedPlan && !props.canCompare
                      ? 'Review the crop path and approve a safe aspect ratio to render and watch your video.'
                      : 'Select up to two dancers. Review wide crops and crossings before export. Dedicated face lock and object tracking aren’t available.'}
      </output>
    </section>
  );
}

export function CropPathOverlay(props: {
  plan?: ReframePlan;
  frame: number;
  editable: boolean;
  onCommit: (box: { x: number; y: number; width: number; height: number }, frame: number) => void;
}) {
  const keyframe = props.plan?.cropKeyframes.reduce((closest, item) =>
    Math.abs(item.timelineFrame - props.frame) < Math.abs(closest.timelineFrame - props.frame)
      ? item
      : closest,
  );
  if (!keyframe) return null;
  const startDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!props.editable) return;
    const element = event.currentTarget;
    const parent = element.parentElement;
    if (!parent) return;
    element.setPointerCapture(event.pointerId);
    const origin = { x: event.clientX, y: event.clientY, box: keyframe.box };
    const move = (moveEvent: PointerEvent) => {
      const bounds = parent.getBoundingClientRect();
      const x = Math.max(
        0,
        Math.min(
          1 - origin.box.width,
          origin.box.x + (moveEvent.clientX - origin.x) / bounds.width,
        ),
      );
      const y = Math.max(
        0,
        Math.min(
          1 - origin.box.height,
          origin.box.y + (moveEvent.clientY - origin.y) / bounds.height,
        ),
      );
      element.style.left = `${x * 100}%`;
      element.style.top = `${y * 100}%`;
      element.dataset.nextBox = JSON.stringify({ ...origin.box, x, y });
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      const next = element.dataset.nextBox;
      if (next) props.onCommit(JSON.parse(next), props.frame);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end, { once: true });
  };
  return (
    <button
      type="button"
      aria-label={props.editable ? 'Drag crop frame' : 'Crop frame preview'}
      className={`smart-crop-frame ${props.editable ? 'is-editable' : ''}`}
      style={{
        left: `${keyframe.box.x * 100}%`,
        top: `${keyframe.box.y * 100}%`,
        width: `${keyframe.box.width * 100}%`,
        height: `${keyframe.box.height * 100}%`,
      }}
      onPointerDown={startDrag}
    >
      <span>{props.editable ? 'drag · manual keyframe' : 'crop path'}</span>
    </button>
  );
}
