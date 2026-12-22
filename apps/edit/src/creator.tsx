import './edit.css';
import type { DanceLook } from '@/lib/dance-look';
import type { NodeAgentDepthMode, NodeAgentTraceStep } from '@/lib/nodeagent-contract';
import {
  type FramingPolicy,
  type ReframeCritic,
  type ReframePlan,
  type SubjectTrack,
  addManualCropOverride,
  combineSubjectTracks,
  planSmartReframe,
  validateSmartReframe,
} from '@/lib/smart-reframe';
import { ConvexProvider, ConvexReactClient } from 'convex/react';
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { exportBrowserEditPlan } from './browser-export';
import { type PoseSeed, matchPoseSeeds, trackLocalPoseSubjects } from './browser-subject-tracker';
import type { CreatorAgentRequest } from './creator-agent-panel';
import { decideCreatorAutoApproval } from './creator-autonomy';
import type { PlanningReceipt } from './creator-caseflow';
import { useCreatorCaseflow } from './creator-caseflow';
import {
  type CreatorPreset,
  DEMO_SOURCE_URL,
  createLocalMediaIndex,
  outputsForPreset,
  runCreatorPipeline,
  sha256,
} from './creator-pipeline';
import { CreatorRunInspector } from './creator-run-inspector';
import { CreatorStart, CreatorWorkspace } from './creator-workspace';

type SourceState = {
  name: string;
  url: string;
  fileName: string;
  blob: Blob;
  durationMs: number;
  width: number;
  height: number;
};

const DEMO_TRANSCRIPT =
  'Most coding agents stop when the code exists. We built NodeVideo so one source can become a clean master, a golden quote, and a launch-ready story. The agent plans the work, specialized tools execute it, and every variant stays reviewable before export.';

function inspectVideo(blob: Blob, url: string, name: string): Promise<SourceState> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () =>
      resolve({
        name,
        url,
        fileName: name.toLowerCase().endsWith('.mp4') ? name : 'source.mp4',
        blob,
        durationMs: Math.max(1, video.duration * 1_000),
        width: video.videoWidth || 1280,
        height: video.videoHeight || 720,
      });
    video.onerror = () =>
      reject(new Error('The selected file could not be read as a browser-playable video.'));
    video.src = url;
  });
}

function downloadJson(value: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }),
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

type CreatorCaseflow = ReturnType<typeof useCreatorCaseflow>;
type CreatorBoot = {
  creationStarted: boolean;
  setCreationStarted?: (value: boolean) => void;
  caseflow: CreatorCaseflow;
  offline?: boolean;
};

function ConnectedCreator() {
  const [creationStarted, setCreationStarted] = useState(false);
  const inspectorMode = /^\/creator\/runs\/[^/]+\/proof\/?$/u.test(location.pathname);
  const caseflow = useCreatorCaseflow(creationStarted || inspectorMode);
  return (
    <CreatorPipeline
      creationStarted={creationStarted}
      setCreationStarted={setCreationStarted}
      caseflow={caseflow}
    />
  );
}

const unavailable = async (): Promise<never> => {
  throw new Error('Cloud workspace is not connected in this preview.');
};

const offlineCaseflow: CreatorCaseflow = {
  locator: null,
  remote: undefined,
  latestProposal: undefined,
  latestVersion: undefined,
  latestResumableExecution: undefined,
  initializationError: '',
  appendMessage: unavailable,
  markSourceReady: unavailable,
  createProposal: unavailable,
  decideProposal: unavailable,
  proposeExecutor: unavailable,
  approveExecutor: unavailable,
  chooseExecutorAlternative: unavailable,
  issueConsumerReceipt: unavailable,
};

function CreatorPipeline({ creationStarted, setCreationStarted, caseflow, offline }: CreatorBoot) {
  const inspectorMode = !offline && /^\/creator\/runs\/[^/]+\/proof\/?$/u.test(location.pathname);
  const [source, setSource] = useState<SourceState | null>(null);
  const [sourceDigest, setSourceDigest] = useState('');
  const [transcript, setTranscript] = useState(DEMO_TRANSCRIPT);
  const [prompt, setPrompt] = useState(
    'Create a clean master and launch variants. Preserve meaning, keep the strongest source-grounded quote, and show every proposed cut before export.',
  );
  const [preset, setPreset] = useState<CreatorPreset>(offline ? 'reframe' : 'founder');
  const [result, setResult] = useState<ReturnType<typeof runCreatorPipeline> | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [approved, setApproved] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState('Load a source to begin.');
  const [exportRatio, setExportRatio] = useState(0);
  const [version, setVersion] = useState(1);
  const [subjectTracks, setSubjectTracks] = useState<SubjectTrack[]>([]);
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);
  const selectedTrack = useMemo(
    () =>
      combineSubjectTracks(
        selectedTrackIds.flatMap((id) => subjectTracks.filter((track) => track.id === id)),
        source ? Math.ceil(source.durationMs * 0.03) : undefined,
      ),
    [selectedTrackIds, subjectTracks, source],
  );
  const [reframePlans, setReframePlans] = useState<ReframePlan[]>([]);
  const [reframeCritics, setReframeCritics] = useState<Record<string, ReframeCritic>>({});
  const [reframeStatus, setReframeStatus] = useState<
    'idle' | 'analyzing' | 'ready' | 'no-subject' | 'planned' | 'failed'
  >('idle');
  const [reframeProgress, setReframeProgress] = useState(0);
  const [framingPolicy, setFramingPolicy] = useState<FramingPolicy>('full-body-safe');
  const [reframeMotion, setReframeMotion] =
    useState<ReframePlan['intent']['motionPreset']>('full-body-safe');
  const [danceLook, setDanceLook] = useState<DanceLook>('original');
  const [localRendered, setLocalRendered] = useState<{
    url: string;
    sourceDigest: string;
    look: DanceLook;
    crop: ReframePlan;
  }>();
  useEffect(
    () => () => {
      if (localRendered) URL.revokeObjectURL(localRendered.url);
    },
    [localRendered],
  );
  const [localApproval, setLocalApproval] = useState<{
    crop: ReframePlan;
    sourceDigest: string;
    revision: number;
    approvedAt: string;
    look: DanceLook;
  }>();
  const [localReceipt, setLocalReceipt] = useState<Record<string, unknown>>();
  const sourceUrlRef = useRef('');
  const sourceRevision = useRef(0);
  const selected =
    result?.variants.find((variant) => variant.id === selectedId) ?? result?.variants[0];
  const pendingApprovals =
    selected?.semanticPlan.approvals.filter((item) => item.status === 'required').length ?? 0;

  useEffect(() => {
    if (caseflow.remote) setVersion(caseflow.remote.case.currentArtifactVersion);
  }, [caseflow.remote]);

  const latestConflictId = caseflow.remote?.timeline
    .slice()
    .reverse()
    .find((entry) => entry.kind === 'proposal.conflicted')?._id;
  useEffect(() => {
    if (!latestConflictId || !caseflow.remote) return;
    setStatus(
      `Stale proposal rejected. Canonical project version ${caseflow.remote.case.currentArtifactVersion} remains unchanged.`,
    );
  }, [caseflow.remote, latestConflictId]);

  useEffect(() => {
    if (!source || !sourceDigest || caseflow.remote?.run.currentStage !== 'intake') return;
    void caseflow.markSourceReady(source.name, sourceDigest).catch((error) => {
      setStatus(
        error instanceof Error
          ? `Source is local, but durable stage sync failed: ${error.message}`
          : 'Source is local, but durable stage sync failed.',
      );
    });
  }, [caseflow.markSourceReady, caseflow.remote?.run.currentStage, source, sourceDigest]);

  useEffect(() => {
    if (result || !caseflow.latestProposal?.payloadJson) return;
    try {
      const candidate = JSON.parse(caseflow.latestProposal.payloadJson) as ReturnType<
        typeof runCreatorPipeline
      >;
      if (
        !candidate ||
        !Array.isArray(candidate.variants) ||
        !candidate.variantSet ||
        !candidate.compiledRecipe ||
        !candidate.mediaIndex
      ) {
        setStatus(
          'The durable proposal is preserved, but it is not a reopenable NodeVideo campaign snapshot.',
        );
        return;
      }
      setResult(candidate);
      setSelectedId('');
    } catch {
      setStatus('The durable proposal exists, but its artifact snapshot could not be reopened.');
    }
  }, [caseflow.latestProposal?.payloadJson, result]);

  useEffect(
    () => () => {
      if (sourceUrlRef.current.startsWith('blob:')) URL.revokeObjectURL(sourceUrlRef.current);
    },
    [],
  );

  const loadDemo = async () => {
    const revision = ++sourceRevision.current;
    setLocalRendered(undefined);
    setLocalApproval(undefined);
    setLocalReceipt(undefined);
    setSource(null);
    setReframeStatus('idle');
    setStatus('Loading the bundled rights-cleared demo source…');
    const response = await fetch(DEMO_SOURCE_URL);
    if (!response.ok) throw new Error('The bundled demo source is unavailable.');
    const blob = await response.blob();
    const inspected = await inspectVideo(blob, DEMO_SOURCE_URL, 'nodevideo-demo.mp4');
    const digest = await sha256(blob);
    if (revision !== sourceRevision.current) return;
    setResult(null);
    setSubjectTracks([]);
    setSelectedTrackIds([]);
    setReframePlans([]);
    setReframeCritics({});
    setReframeStatus('idle');
    setSource(inspected);
    setTranscript(DEMO_TRANSCRIPT);
    setSourceDigest(digest);
    setStatus('Demo source ready. Media remains in this tab.');
  };

  const onUpload = async (file?: File) => {
    if (!file) return;
    const revision = ++sourceRevision.current;
    setLocalRendered(undefined);
    setLocalApproval(undefined);
    setLocalReceipt(undefined);
    setSource(null);
    if (sourceUrlRef.current.startsWith('blob:')) URL.revokeObjectURL(sourceUrlRef.current);
    const url = URL.createObjectURL(file);
    sourceUrlRef.current = url;
    setResult(null);
    setSubjectTracks([]);
    setSelectedTrackIds([]);
    setReframePlans([]);
    setReframeCritics({});
    setReframeStatus('idle');
    setStatus('Opening video locally…');
    let inspected: SourceState;
    let digest: string;
    try {
      inspected = await inspectVideo(file, url, file.name);
      digest = await sha256(file);
    } catch {
      if (revision === sourceRevision.current)
        setStatus('This browser could not open the video. Try a compatible MP4 (H.264).');
      URL.revokeObjectURL(url);
      return;
    }
    if (revision !== sourceRevision.current) return;
    setSource(inspected);
    setSourceDigest(digest);
    setStatus(
      'Source ready. Add a transcript for quote-aware variants, or compile from media metadata only.',
    );
  };

  const compile = async (request = prompt) => {
    if (!source) return null;
    setStatus('Indexing once, routing executors, and compiling variants…');
    const hash = await sha256(source.blob);
    const mediaIndex = createLocalMediaIndex({
      assetId: 'asset.creator-source',
      hash,
      durationMs: source.durationMs,
      width: source.width,
      height: source.height,
      transcript,
    });
    const next = runCreatorPipeline({
      mediaIndex,
      preset,
      prompt: request,
      reframePlans: preset === 'reframe' ? reframePlans : undefined,
    });
    setResult(next);
    setSelectedId(next.variants[0]?.id ?? '');
    setApproved(new Set());
    setStatus(
      `${next.variants.length} variants compiled from one shared MediaIndex. Review before export.`,
    );
    return next;
  };

  const analyzeSubjects = async (seeds: PoseSeed[] = []) => {
    if (!source) return;
    const revision = sourceRevision.current;
    setReframeStatus('analyzing');
    setSubjectTracks([]);
    setSelectedTrackIds([]);
    setReframePlans([]);
    setReframeCritics({});
    setResult(null);
    setReframeProgress(0);
    setStatus('Detecting and tracking subjects locally. No frames leave this browser.');
    try {
      const tracks = await trackLocalPoseSubjects({
        url: source.url,
        assetId: 'asset.creator-source',
        durationMs: source.durationMs,
        frameRate: 30,
        denseTimeline: true,
        onProgress: (progress) => {
          if (revision === sourceRevision.current) setReframeProgress(progress);
        },
      });
      if (revision !== sourceRevision.current) return;
      const matched = seeds.length
        ? matchPoseSeeds(tracks, seeds)
        : tracks.length === 1
          ? [tracks[0].id]
          : [];
      setSubjectTracks(tracks);
      setSelectedTrackIds(matched);
      setReframeStatus(tracks.length ? 'ready' : 'no-subject');
      setStatus(
        tracks.length
          ? `${tracks.length} subject track${tracks.length === 1 ? '' : 's'} found locally. Select one or two dancers, then generate the crop path.`
          : 'No stable person track was found. Use another source or retain the uncropped master.',
      );
    } catch (error) {
      if (revision !== sourceRevision.current) return;
      setReframeStatus('failed');
      setStatus(error instanceof Error ? error.message : 'Local subject tracking failed.');
    }
  };

  const buildReframePlans = () => {
    if (!source) return;
    const track = selectedTrack;
    if (!track) {
      setStatus('Detect and select a subject before generating a crop path.');
      return;
    }
    const plans = outputsForPreset('reframe').map((output) =>
      planSmartReframe({
        track,
        source,
        intent: {
          subjectTrackIds: selectedTrackIds,
          aspectRatio: output.aspectRatio,
          policy: framingPolicy,
          anchor: 'center',
          movementMargin: framingPolicy === 'full-body-safe' ? 0.18 : 0.1,
          allowBodyClipping: false,
          motionPreset: reframeMotion,
        },
      }),
    );
    setReframePlans(plans);
    setReframeCritics(
      Object.fromEntries(plans.map((plan) => [plan.id, validateSmartReframe(track, plan)])),
    );
    setReframeStatus('planned');
    setStatus(
      `Crop paths generated for ${plans.map((plan) => plan.intent.aspectRatio).join(', ')} from the selected dancer tracks. Review or drag a manual keyframe before asking NodeAgent to propose the variants.`,
    );
  };

  const applyManualCrop = (
    aspectRatio: string,
    box: { x: number; y: number; width: number; height: number },
    frame: number,
  ) => {
    const track = selectedTrack;
    if (!track) return;
    setReframePlans((current) => {
      const plans = current.map((plan) =>
        plan.intent.aspectRatio === aspectRatio
          ? addManualCropOverride(plan, { timelineFrame: frame, box })
          : plan,
      );
      setReframeCritics(
        Object.fromEntries(plans.map((plan) => [plan.id, validateSmartReframe(track, plan)])),
      );
      return plans;
    });
    setResult(null);
    setStatus(
      'Manual crop keyframe saved with precedence. Ask NodeAgent to compile a fresh proposal.',
    );
  };

  const applyProposalApproval = async (input: {
    variant: NonNullable<typeof selected>;
    proposalId: Parameters<typeof caseflow.decideProposal>[0];
    proposalDigest: string;
    automatic: boolean;
  }) => {
    try {
      const decision = await caseflow.decideProposal(
        input.proposalId,
        input.proposalDigest,
        'approved',
      );
      if (!decision.applied) {
        setStatus(
          `Approval failed closed: this proposal was based on an older artifact version. Project version ${decision.version} remains canonical.`,
        );
        return false;
      }
      setResult((current) =>
        current
          ? {
              ...current,
              variants: current.variants.map((variant) =>
                variant.id === input.variant.id
                  ? {
                      ...variant,
                      semanticPlan: {
                        ...variant.semanticPlan,
                        approvals: variant.semanticPlan.approvals.map((approval) => ({
                          ...approval,
                          status: 'approved' as const,
                        })),
                      },
                    }
                  : variant,
              ),
              variantSet: {
                ...current.variantSet,
                variants: current.variantSet.variants.map((variant) =>
                  variant.id === input.variant.id
                    ? { ...variant, status: 'accepted' as const }
                    : variant,
                ),
              },
            }
          : current,
      );
      setApproved((current) => new Set(current).add(input.variant.id));
      setVersion(decision.version);
      setStatus(
        input.automatic
          ? `${input.variant.title} applied automatically as project version ${decision.version}. Restore remains available.`
          : `${input.variant.title} approved as project version ${decision.version}.`,
      );
      return true;
    } catch (error) {
      setStatus(
        error instanceof Error
          ? `Approval failed closed: ${error.message}`
          : 'Approval failed closed before the canonical artifact changed.',
      );
      return false;
    }
  };

  const sendAgentRequest = async (message: string, request: CreatorAgentRequest) => {
    const isResume = Boolean(request.resumeExecutionKey);
    const promptDigest = await sha256(new Blob([message], { type: 'text/plain' }));
    setPrompt(message);
    if (!isResume) {
      await caseflow.appendMessage('user', message, {
        route: request.route,
        scope: request.scope,
        executionKey: request.route === 'openrouter-free' ? promptDigest : undefined,
      });
    }
    if (request.route === 'openrouter-free' && !request.externalConsent) {
      const blocked = {
        text: 'External planning consent was not granted. No OpenRouter request was sent and the canonical artifact is unchanged.',
        tools: [],
        meta: 'blocked · consent off · zero external requests',
      };
      await caseflow.appendMessage('assistant', blocked.text, { meta: blocked.meta });
      return blocked;
    }
    if (!source && !isResume) {
      const blocked = {
        text: 'Attach a source from the vault first. I will keep it local while indexing and will show any proposed external executor before media leaves the device.',
        tools: [],
        meta: 'blocked · no source · no executor started',
      };
      await caseflow.appendMessage('assistant', blocked.text, { meta: blocked.meta });
      return blocked;
    }
    if (preset === 'reframe' && !reframePlans.length && !isResume) {
      const blocked = {
        text: 'Smart Reframe needs a selected subject and a generated crop path before I can create a trustworthy proposal. Run local subject detection, select the intended person, and generate the path first.',
        tools: [],
        meta: 'blocked · missing reframe plan · zero external requests',
      };
      await caseflow.appendMessage('assistant', blocked.text, { meta: blocked.meta });
      return blocked;
    }
    let planner:
      | {
          text: string;
          provider: string;
          model: string;
          inputTokens: number;
          outputTokens: number;
          latencyMs: number;
          costUsd: number;
          runId: string;
          iterations: number;
          depthMode: NodeAgentDepthMode;
          resumed: boolean;
          resumable: boolean;
          degradedReason?: string;
          trace: NodeAgentTraceStep[];
          schemaRepaired: boolean;
          operations: Array<{ kind: string; reason: string }>;
        }
      | undefined;
    let plannerFailure = '';
    if (request.route === 'openrouter-free') {
      try {
        const response = await fetch('/api/creator-agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            request: message,
            transcript: transcript.slice(0, 12_000),
            ...(source
              ? {
                  source: {
                    fileName: source.fileName,
                    durationMs: source.durationMs,
                    width: source.width,
                    height: source.height,
                  },
                }
              : {}),
            scope: request.scope,
            memory: caseflow.remote?.messages
              .filter((entry) => entry.role === 'user' || entry.role === 'assistant')
              .slice(-8)
              .map((entry) => ({ role: entry.role, text: entry.text.slice(0, 2_000) })),
            ...(caseflow.locator && caseflow.remote?.run
              ? {
                  durability: {
                    caseId: caseflow.locator.caseId,
                    runId: caseflow.remote.run._id,
                    ownerKey: caseflow.locator.ownerKey,
                    executionKey: request.resumeExecutionKey ?? promptDigest,
                    requestDigest: promptDigest,
                  },
                }
              : {}),
          }),
        });
        const payload = (await response.json()) as {
          ok?: boolean;
          text?: string;
          provider?: string;
          model?: string;
          plan?: { operations?: Array<{ kind?: string; reason?: string }> };
          inputTokens?: number;
          outputTokens?: number;
          latencyMs?: number;
          costUsd?: number;
          schemaRepaired?: boolean;
          runId?: string;
          iterations?: number;
          depthMode?: NodeAgentDepthMode;
          resumed?: boolean;
          resumable?: boolean;
          degradedReason?: string;
          trace?: NodeAgentTraceStep[];
          error?: string;
        };
        const operations = payload.plan?.operations?.flatMap((operation) =>
          operation.kind && operation.reason
            ? [{ kind: operation.kind, reason: operation.reason }]
            : [],
        );
        if (
          !response.ok ||
          !payload.ok ||
          !payload.text ||
          !payload.model ||
          !payload.provider ||
          !operations?.length
        ) {
          throw new Error(payload.error ?? 'The free router returned no usable plan.');
        }
        planner = {
          text: payload.text,
          provider: payload.provider,
          model: payload.model,
          inputTokens: payload.inputTokens ?? 0,
          outputTokens: payload.outputTokens ?? 0,
          latencyMs: payload.latencyMs ?? 0,
          costUsd: payload.costUsd ?? 0,
          runId: payload.runId ?? 'unavailable',
          iterations: payload.iterations ?? 1,
          depthMode: payload.depthMode ?? 'single_pass_degraded',
          resumed: payload.resumed ?? false,
          resumable: payload.resumable ?? false,
          degradedReason: payload.degradedReason,
          trace: payload.trace ?? [],
          schemaRepaired: payload.schemaRepaired ?? false,
          operations,
        };
      } catch (error) {
        plannerFailure =
          error instanceof Error ? error.message : 'The OpenRouter free route was unavailable.';
      }
    }
    if (!source) {
      if (!planner) throw new Error(plannerFailure || 'The durable review could not resume.');
      const reply = {
        text: `${planner.text}\n\nThe durable review ${planner.depthMode === 'iterative' ? 'completed' : 'checkpoint remains resumable'}. Reattach the local source when you want to compile another proposal; no media was persisted or uploaded.`,
        tools: planner.trace.map((step) => ({
          name: `${step.kind === 'model' ? 'Model' : step.kind === 'tool' ? 'Grounding tool' : 'Agent status'} · ${step.status}`,
          detail: step.detail,
        })),
        meta: `${planner.depthMode} · durable resume · ${planner.model}`,
      };
      await caseflow.appendMessage('assistant', reply.text, {
        meta: reply.meta,
        tools: reply.tools,
      });
      return reply;
    }
    const typedPlanningInput = planner
      ? `${message}\n\nValidated planning operations:\n${planner.operations
          .map((operation) => `${operation.kind}: ${operation.reason}`)
          .join('\n')}`
      : message;
    const next = await compile(typedPlanningInput);
    if (!next) throw new Error('The source could not be compiled.');
    const planningReceipt: PlanningReceipt = {
      requestedRoute:
        request.route === 'openrouter-free' ? 'openrouter/free' : 'local/deterministic',
      resolvedProvider: planner?.provider ?? 'nodevideo',
      resolvedModel: planner?.model ?? 'deterministic-founder-variant-compiler-v2',
      promptDigest,
      inputScope: {
        prompt: true,
        transcript: request.route === 'openrouter-free',
        sourceMetadata: request.route === 'openrouter-free',
        rawMediaUploaded: false,
      },
      tokensIn: planner?.inputTokens ?? 0,
      tokensOut: planner?.outputTokens ?? 0,
      costUsd: planner?.costUsd ?? 0,
      latencyMs: planner?.latencyMs ?? 0,
      runId: planner?.runId,
      agentDepth: planner?.depthMode ?? 'deterministic',
      iterations: planner?.iterations ?? 0,
      resumed: planner?.resumed ?? false,
      resumable: planner?.resumable ?? false,
      trace: planner?.trace,
      result:
        request.route === 'openrouter-free' && !planner ? 'fallback_used' : 'proposal_created',
      ...(plannerFailure || planner?.degradedReason
        ? { fallbackReason: plannerFailure || planner?.degradedReason }
        : {}),
    };
    const proposal = await caseflow.createProposal(next, planningReceipt);
    const proposedVariant = next.variants[0];
    const autoDecision = decideCreatorAutoApproval({
      mode: request.approvalMode,
      route: request.route,
      scope: request.scope,
      pendingMeaningApprovals:
        proposedVariant?.semanticPlan.approvals.filter((item) => item.status === 'required')
          .length ?? 0,
    });
    const autoApplied =
      autoDecision.action === 'apply' && proposedVariant
        ? await applyProposalApproval({
            variant: proposedVariant,
            proposalId: proposal.proposalId,
            proposalDigest: proposal.proposalDigest,
            automatic: true,
          })
        : false;
    if (request.route === 'higgsfield') {
      const executorPrompt =
        'A clean cinematic macro shot of a luminous modular video-editing timeline assembling itself from source clips into three aspect-ratio variants, dark studio background, chartreuse interface accents, no people, no logos, no text, smooth controlled camera move';
      const parameters = {
        aspectRatio: '16:9',
        bitrateMode: 'standard',
        duration: 5,
        generateAudio: false,
        genre: 'auto',
        mode: 'fast',
        resolution: '480p',
      };
      const executorPromptDigest = await sha256(new Blob([executorPrompt], { type: 'text/plain' }));
      const parametersDigest = await sha256(
        new Blob([JSON.stringify(parameters)], { type: 'application/json' }),
      );
      await caseflow.proposeExecutor(
        proposal.proposalId,
        {
          schemaVersion: 'nodevideo.executor-input-manifest/v1',
          sourceAssetIds: [source.name],
          promptDigest: executorPromptDigest,
          parametersDigest,
          rawMediaUploaded: false,
        },
        {
          executor: 'higgsfield',
          job: 'seedance_2_0',
          durationSeconds: 5,
          mediaLeavingDevice: [source.name],
          estimatedCredits: 7.5,
          currentBalanceCredits: 10,
          outputUse: 'optional platform-hero variant',
          canonicalVideoAffected: false,
          quotedAt: Date.now(),
        },
      );
    }
    const proposalReply =
      request.route === 'higgsfield'
        ? `I analyzed the source locally and prepared ${next.variants.length} reviewable variants. Higgsfield is only a proposed executor: no media was uploaded and no credits were spent. Review the edit and obtain a fresh cost-and-egress approval before any cloud generation.`
        : request.route === 'openrouter-free' && planner
          ? `${planner.text}\n\n${planner.depthMode === 'iterative' ? 'I reviewed the draft against deterministic source and scope checks' : `The model review pass degraded (${planner.degradedReason}); I retained the schema-valid first pass`} and prepared ${next.variants.length} reviewable variants. Nothing has been applied or exported.`
          : request.route === 'openrouter-free'
            ? `The free planning route was unavailable, so I fell back to deterministic local planning: ${plannerFailure} I still prepared ${next.variants.length} reviewable variants without changing or uploading the source.`
            : `I analyzed the source once and prepared ${next.variants.length} reviewable variants. I have not exported or uploaded anything.`;
    const replyText = `${proposalReply}\n\n${
      autoApplied
        ? `Auto mode applied ${proposedVariant?.title ?? 'the safe local variant'} as a reversible project version. You can restore it from Review.`
        : `The proposal remains reviewable: ${autoDecision.reason}`
    }`;
    const tools = [
      { name: 'Media index', detail: 'Source metadata and transcript context indexed locally' },
      { name: 'Story planner', detail: 'Source-grounded quote and edit intent compiled' },
      ...(preset === 'reframe'
        ? [
            {
              name: 'Local subject tracker',
              detail: `${selectedTrackIds.join(' + ')} · ${selectedTrack?.observations.length ?? 0} timeline observations · no frame egress`,
            },
            {
              name: 'Smart Reframe planner',
              detail: `${reframePlans.length} aspect-ratio paths · ${reframePlans.reduce((sum, plan) => sum + plan.cropKeyframes.length, 0)} crop keyframes · ${reframePlans.reduce((sum, plan) => sum + plan.manualOverrides.length, 0)} manual overrides`,
            },
          ]
        : []),
      ...(request.route === 'openrouter-free'
        ? [
            {
              name: 'Free model router',
              detail: planner
                ? `${planner.model} · ${planner.depthMode === 'iterative' ? `${planner.iterations}-pass agent loop` : 'single-pass degraded'} · ${planner.latencyMs} ms · ${planner.inputTokens} → ${planner.outputTokens} tokens · $0.00${planner.schemaRepaired ? ' · allowlist schema repaired' : ''}`
                : `Deterministic fallback · ${plannerFailure}`,
            },
            ...(planner?.trace.map((step) => ({
              name: `${step.kind === 'model' ? 'Model' : step.kind === 'tool' ? 'Grounding tool' : 'Agent status'} · ${step.status}`,
              detail: `${step.detail}${step.model ? ` · ${step.model}` : ''}${step.latencyMs ? ` · ${step.latencyMs} ms` : ''}`,
            })) ?? []),
          ]
        : []),
      {
        name: 'Executor router',
        detail:
          request.route === 'higgsfield'
            ? 'Higgsfield held behind exact cost, privacy, and media-egress approval'
            : `${next.compiledRecipe.stages.length} stages routed with $${next.compiledRecipe.estimatedCostUsd.toFixed(2)} estimated local cost`,
      },
    ];
    const meta = `${request.route === 'higgsfield' ? 'proposal-only · Higgsfield gated' : request.route === 'openrouter-free' && planner ? `${planner.depthMode === 'iterative' ? 'iterative' : 'degraded'} · openrouter/free → ${planner.model}` : request.route === 'openrouter-free' ? 'completed · deterministic fallback' : 'completed · deterministic local'} · ${request.scope === 'campaign-variants' ? 'all campaign variants' : 'selected variant'}`;
    await caseflow.appendMessage('assistant', replyText, {
      meta,
      tools,
      planningReceipt: { ...planningReceipt, proposalDigest: proposal.proposalDigest },
      proposalId: proposal.proposalId,
    });
    return {
      text: replyText,
      tools,
      meta,
    };
  };

  const resumeAgentRequest = async () => {
    const execution = caseflow.latestResumableExecution;
    if (!execution) throw new Error('No resumable NodeAgent checkpoint is available.');
    return sendAgentRequest(execution.requestText, {
      route: 'openrouter-free',
      scope: 'campaign-variants',
      externalConsent: true,
      approvalMode: 'ask',
      resumeExecutionKey: execution.executionKey,
    });
  };

  const approve = async () => {
    if (!selected || !caseflow.latestProposal) return;
    await applyProposalApproval({
      variant: selected,
      proposalId: caseflow.latestProposal._id,
      proposalDigest: caseflow.latestProposal.payloadDigest,
      automatic: false,
    });
  };

  const restoreDraft = async () => {
    if (!selected || !approved.has(selected.id)) return;
    if (!result) return;
    const candidate = {
      ...result,
      variants: result.variants.map((variant) =>
        variant.id === selected.id
          ? {
              ...variant,
              semanticPlan: {
                ...variant.semanticPlan,
                approvals: variant.semanticPlan.approvals.map((approval) => ({
                  ...approval,
                  status: 'required' as const,
                })),
              },
            }
          : variant,
      ),
      variantSet: {
        ...result.variantSet,
        variants: result.variantSet.variants.map((variant) =>
          variant.id === selected.id ? { ...variant, status: 'awaiting-review' as const } : variant,
        ),
      },
    };
    const promptDigest = await sha256(new Blob(['restore approved draft'], { type: 'text/plain' }));
    await caseflow.createProposal(candidate, {
      requestedRoute: 'local/deterministic',
      resolvedProvider: 'nodevideo',
      resolvedModel: 'deterministic-restore-proposal-v1',
      promptDigest,
      inputScope: {
        prompt: true,
        transcript: false,
        sourceMetadata: false,
        rawMediaUploaded: false,
      },
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
      latencyMs: 0,
      result: 'proposal_created',
    });
    setResult(candidate);
    setApproved((current) => {
      const next = new Set(current);
      next.delete(selected.id);
      return next;
    });
    setStatus(
      `${selected.title} restore is now a reviewable proposal against project version ${version}.`,
    );
  };

  const reject = async () => {
    if (!selected || !caseflow.latestProposal) return;
    try {
      await caseflow.decideProposal(
        caseflow.latestProposal._id,
        caseflow.latestProposal.payloadDigest,
        'rejected',
      );
      setResult((current) =>
        current
          ? {
              ...current,
              variants: current.variants.map((variant) =>
                variant.id === selected.id
                  ? {
                      ...variant,
                      semanticPlan: {
                        ...variant.semanticPlan,
                        approvals: variant.semanticPlan.approvals.map((approval) => ({
                          ...approval,
                          status: 'rejected' as const,
                        })),
                      },
                    }
                  : variant,
              ),
              variantSet: {
                ...current.variantSet,
                variants: current.variantSet.variants.map((variant) =>
                  variant.id === selected.id
                    ? { ...variant, status: 'rejected' as const }
                    : variant,
                ),
              },
            }
          : current,
      );
      setApproved((current) => {
        const next = new Set(current);
        next.delete(selected.id);
        return next;
      });
      setStatus(
        `${selected.title} rejected. Ask NodeAgent for a revision against project version ${version}.`,
      );
    } catch (error) {
      setStatus(
        error instanceof Error
          ? `Rejection failed closed: ${error.message}`
          : 'Rejection failed before any durable decision was recorded.',
      );
    }
  };

  const activeLocalApproval =
    localApproval?.sourceDigest === sourceDigest &&
    localApproval.revision === sourceRevision.current &&
    localApproval.look === danceLook &&
    reframePlans.includes(localApproval.crop)
      ? localApproval
      : undefined;

  const approveLocalCrop = (aspectRatio: string) => {
    if (!source || !sourceDigest) return;
    const crop = reframePlans.find((plan) => plan.intent.aspectRatio === aspectRatio);
    const critic = crop ? reframeCritics[crop.id] : undefined;
    if (!crop || !critic || critic.clippedMoments.length) {
      setStatus('This crop would cut off a selected dancer. Review a wider crop before approval.');
      return;
    }
    setLocalApproval({
      crop,
      sourceDigest,
      revision: sourceRevision.current,
      approvedAt: new Date().toISOString(),
      look: danceLook,
    });
    setLocalReceipt(undefined);
    setStatus(
      `${aspectRatio} crop approved in this browser. Export preserves source audio when present.`,
    );
  };

  const exportLocalCrop = async () => {
    if (!source || !activeLocalApproval || exportRatio > 0) return;
    const { crop, approvedAt, revision, look } = activeLocalApproval;
    const critic = reframeCritics[crop.id];
    if (!critic || critic.clippedMoments.length) return;
    setExportRatio(0.01);
    setStatus('Rendering approved crop with source audio. This stays on-device.');
    let url: string | undefined;
    try {
      const mediaIndex = createLocalMediaIndex({
        assetId: 'asset.creator-source',
        hash: sourceDigest,
        durationMs: source.durationMs,
        width: source.width,
        height: source.height,
        transcript: '',
      });
      const result = runCreatorPipeline({
        mediaIndex,
        preset: 'reframe',
        prompt: 'Keep the selected dancers in frame',
        reframePlans: [crop],
      });
      const variant = result.variants.find(
        (item) => item.output.aspectRatio === crop.intent.aspectRatio,
      );
      if (!variant) throw new Error('The approved crop could not be compiled.');
      const plan = {
        ...variant.rendererPlan,
        tracks: variant.rendererPlan.tracks.filter((track) => track.kind !== 'overlay'),
      };
      const rendered = await exportBrowserEditPlan(plan, {
        assetSources: {
          'asset.creator-source': {
            url: source.url,
            fileName: source.fileName.replace(/[^a-zA-Z0-9._-]/gu, '-'),
          },
        },
        fileName: `dance-${crop.intent.aspectRatio.replace(':', 'x')}.mp4`,
        preserveContinuousSourceAudio: true,
        danceLook: look,
        onProgress: (progress) => setExportRatio(Math.max(0.01, progress.ratio)),
      });
      if (revision !== sourceRevision.current) return;
      url = URL.createObjectURL(rendered.blob);
      await inspectVideo(rendered.blob, url, rendered.fileName);
      if (revision !== sourceRevision.current) return;
      const planDigest = await sha256(
        new Blob([JSON.stringify({ plan, look, preserveContinuousSourceAudio: true })]),
      );
      const outputDigest = await sha256(rendered.blob);
      if (revision !== sourceRevision.current) return;
      setLocalReceipt({
        schemaVersion: 'nodevideo.local-crop-receipt.v1',
        approval: { approvedAt, sourceDigest, planDigest, look },
        selectedTracks: crop.intent.subjectTrackIds,
        aspectRatio: crop.intent.aspectRatio,
        trackingGaps: crop.trackingLossRanges,
        output: { name: rendered.fileName, digest: outputDigest, bytes: rendered.blob.size },
        manifest: rendered.manifest,
        scope: 'local browser, not a cloud approval',
      });
      setLocalRendered({ url: URL.createObjectURL(rendered.blob), sourceDigest, look, crop });
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = rendered.fileName;
      anchor.click();
      const exportedUrl = url;
      url = undefined;
      setTimeout(() => URL.revokeObjectURL(exportedUrl), 60_000);
      setStatus(
        `Exported ${rendered.fileName}. The local receipt binds the approved plan and output.`,
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Local export failed.');
    } finally {
      if (url) URL.revokeObjectURL(url);
      setExportRatio(0);
    }
  };

  const exportVariant = async () => {
    if (!source || !selected || !approved.has(selected.id)) return;
    const cropPlan = reframePlans.find(
      (plan) => plan.intent.aspectRatio === selected.output.aspectRatio,
    );
    const critic = cropPlan ? reframeCritics[cropPlan.id] : undefined;
    if (
      cropPlan?.intent.subjectTrackIds.length === 2 &&
      (!critic || critic.clippedMoments.length)
    ) {
      setStatus(
        'This crop would cut off a selected dancer. Pick a wider version or adjust the crop path before exporting.',
      );
      return;
    }
    setStatus('Rendering locally with browser FFmpeg. Source media is not uploaded.');
    setExportRatio(0.01);
    try {
      const rendered = await exportBrowserEditPlan(selected.rendererPlan, {
        assetSources: {
          'asset.creator-source': {
            url: source.url,
            fileName: source.fileName.replace(/[^a-zA-Z0-9._-]/gu, '-'),
          },
        },
        fileName: `${selected.output.id}.mp4`,
        onProgress: (progress) => setExportRatio(progress.ratio),
      });
      const url = URL.createObjectURL(rendered.blob);
      await inspectVideo(rendered.blob, url, rendered.fileName);
      const outputDigest = await sha256(rendered.blob);
      const receipt = await caseflow.issueConsumerReceipt({
        schemaVersion: 'nodekit.consumer-proof/v1',
        consumer: 'NodeVideo',
        caseflowContract: 'nodekit.caseflow/v1',
        backend: 'convex',
        journey: 'founder-launch-video',
        caseId: caseflow.locator?.caseId,
        runId: caseflow.remote?.run?._id,
        canonicalArtifactVersion: version,
        proposalDigest: caseflow.latestProposal?.payloadDigest,
        output: {
          fileName: rendered.fileName,
          sha256: outputDigest,
          sizeBytes: rendered.blob.size,
        },
        certificationStatus: 'pending-independent-proof',
        twoSessionReactive: false,
        staleProposalRejected: false,
        exactlyOnceApproval: false,
        reloadPreserved: false,
        exportReopened: true,
        deploymentRevisionBound: Boolean(import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA),
        deploymentRevision: import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA || null,
        limitations: [
          'Browser export is video-only in the current convenience renderer.',
          'Cross-session reactivity, stale acceptance, exactly-once approval, and reload preservation remain false until the independent release suite binds those observations to this revision.',
        ],
      });
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = rendered.fileName;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setStatus(
        `Exported and reopened ${rendered.fileName}. Receipt ${receipt.payloadDigest.slice(0, 18)}… binds the output.`,
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Export failed.');
    } finally {
      setExportRatio(0);
    }
  };

  const assetUrls = useMemo(() => (source ? { 'asset.creator-source': source.url } : {}), [source]);

  const downloadPlan = () => {
    if (selected) downloadJson(selected.semanticPlan, `${selected.output.id}-edit-plan-v2.json`);
  };

  const downloadReceipt = () => {
    if (!selected || !result) return;
    downloadJson(
      {
        schemaVersion: 'nodevideo.creator-run-receipt.v1',
        status:
          approved.has(selected.id) || caseflow.latestProposal?.status === 'approved'
            ? 'accepted'
            : 'awaiting-review',
        projectVersion: version,
        mediaIndex: result.mediaIndex,
        intent: result.intent,
        compiledRecipe: result.compiledRecipe,
        variantSet: result.variantSet,
        selectedPlan: selected.semanticPlan,
        limitations: [
          'Browser export omits audio.',
          'Untimed pasted transcripts use low-confidence even distribution.',
          'Higgsfield live cost is not inferred from the website promotion.',
        ],
      },
      `${selected.output.id}-run-receipt.json`,
    );
  };

  const latestExecutor = caseflow.remote?.executorJobs
    .slice()
    .sort((a, b) => b._creationTime - a._creationTime)[0];
  const executorProposal = useMemo(() => {
    if (!latestExecutor) return undefined;
    try {
      const quote = JSON.parse(latestExecutor.quoteJson) as {
        job: string;
        durationSeconds: number;
        mediaLeavingDevice: string[];
        estimatedCredits: number;
        currentBalanceCredits: number;
        outputUse: string;
        canonicalVideoAffected: boolean;
      };
      return {
        id: latestExecutor._id,
        provider: latestExecutor.provider,
        capability: latestExecutor.capability,
        status: latestExecutor.status,
        quoteDigest: latestExecutor.quoteDigest,
        ...quote,
      };
    } catch {
      return undefined;
    }
  }, [latestExecutor]);

  const approveExecutor = async () => {
    if (!latestExecutor) return;
    try {
      await caseflow.approveExecutor(latestExecutor._id, latestExecutor.quoteDigest);
      setStatus('Exact Higgsfield quote approved. No job was submitted and no credits were spent.');
    } catch (error) {
      setStatus(
        error instanceof Error
          ? `Executor approval failed closed: ${error.message}`
          : 'Executor approval failed closed.',
      );
    }
  };

  const chooseExecutorAlternative = async (decision: 'decline' | 'local_alternative') => {
    if (!latestExecutor) return;
    try {
      await caseflow.chooseExecutorAlternative(latestExecutor._id, decision);
      setStatus(
        decision === 'decline'
          ? 'Higgsfield proposal declined. No media left the device and no credits were spent.'
          : 'Local alternative selected. The canonical video remains unchanged until its local proposal is approved.',
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Executor decision failed closed.');
    }
  };

  if (
    !offline &&
    new URLSearchParams(location.search).get('view') === 'intake' &&
    !creationStarted &&
    !caseflow.locator &&
    !inspectorMode
  ) {
    return (
      <CreatorStart
        prompt={prompt}
        source={source}
        preset={preset}
        status={status}
        onPrompt={setPrompt}
        onPreset={setPreset}
        onUpload={(file) => void onUpload(file)}
        onLoadDemo={() => void loadDemo()}
        onStart={() => setCreationStarted?.(true)}
      />
    );
  }

  const Workspace = inspectorMode ? CreatorRunInspector : CreatorWorkspace;

  return (
    <Workspace
      source={source}
      transcript={transcript}
      prompt={prompt}
      preset={preset}
      result={result}
      selected={selected}
      approved={approved}
      status={status}
      exportRatio={exportRatio}
      version={version}
      caseTitle={caseflow.remote?.case.title ?? source?.name ?? 'Untitled edit'}
      {...(!inspectorMode && !offline ? { onOpenAssistant: () => setCreationStarted?.(true) } : {})}
      localPreviewOnly={offline}
      runStage={caseflow.remote?.run?.currentStage ?? 'intake'}
      caseStatus={
        caseflow.initializationError
          ? `failed · ${caseflow.initializationError}`
          : (caseflow.remote?.case.status ?? 'connecting')
      }
      messages={
        caseflow.remote?.messages.map((message) => ({
          id: message._id,
          role: message.role === 'tool' ? 'assistant' : message.role,
          text: message.text,
          createdAt: message.createdAt,
          ...(message.metadataJson
            ? {
                meta: (() => {
                  try {
                    const metadata = JSON.parse(message.metadataJson) as { meta?: string };
                    return metadata.meta;
                  } catch {
                    return undefined;
                  }
                })(),
              }
            : {}),
        })) ?? []
      }
      caseflowReady={Boolean(caseflow.locator && caseflow.remote?.run)}
      resumableRun={
        caseflow.latestResumableExecution
          ? {
              executionKey: caseflow.latestResumableExecution.executionKey,
              phase: caseflow.latestResumableExecution.phase,
              updatedAt: caseflow.latestResumableExecution.updatedAt,
            }
          : undefined
      }
      proposalDigest={caseflow.latestProposal?.payloadDigest}
      proposalStatus={caseflow.latestProposal?.status}
      executorProposal={executorProposal}
      smartReframe={{
        tracks: subjectTracks,
        selectedTrackIds,
        plans: reframePlans,
        critics: reframeCritics,
        status: reframeStatus,
        progress: reframeProgress,
        policy: framingPolicy,
        motionPreset: reframeMotion,
      }}
      assetUrls={assetUrls}
      onUpload={(file) => void onUpload(file)}
      onLoadDemo={() => void loadDemo()}
      onPreset={setPreset}
      onPrompt={setPrompt}
      onTranscript={setTranscript}
      onAgentSend={sendAgentRequest}
      onAgentResume={resumeAgentRequest}
      onSelectVariant={setSelectedId}
      onApprove={approve}
      onReject={reject}
      onRestore={restoreDraft}
      onExport={() => void exportVariant()}
      danceLook={danceLook}
      onDanceLook={(look) => {
        setDanceLook(look);
        setLocalApproval(undefined);
        setLocalReceipt(undefined);
        setLocalRendered(undefined);
      }}
      renderedCropUrl={
        localRendered &&
        activeLocalApproval &&
        localRendered.sourceDigest === sourceDigest &&
        localRendered.look === danceLook &&
        localRendered.crop === activeLocalApproval.crop
          ? localRendered.url
          : undefined
      }
      localCropApproval={activeLocalApproval?.crop.intent.aspectRatio}
      onApproveLocalCrop={approveLocalCrop}
      onExportLocalCrop={() => void exportLocalCrop()}
      onDownloadLocalReceipt={
        localReceipt && activeLocalApproval
          ? () => downloadJson(localReceipt, 'dance-export-receipt.json')
          : undefined
      }
      onDownloadPlan={downloadPlan}
      onDownloadReceipt={downloadReceipt}
      onApproveExecutor={() => void approveExecutor()}
      onDeclineExecutor={() => void chooseExecutorAlternative('decline')}
      onUseLocalExecutor={() => void chooseExecutorAlternative('local_alternative')}
      onAnalyzeSubjects={(seeds) => void analyzeSubjects(seeds)}
      onSelectSubject={(id) => {
        setSelectedTrackIds((current) =>
          current.includes(id)
            ? current.filter((item) => item !== id)
            : current.length < 2
              ? [...current, id]
              : current,
        );
        setReframePlans([]);
        setReframeCritics({});
        setResult(null);
        setReframeStatus('ready');
        setStatus('Subject changed. Generate fresh crop paths before creating a proposal.');
      }}
      onReframePolicy={(policy) => {
        setFramingPolicy(policy);
        setReframePlans([]);
        setReframeCritics({});
        setResult(null);
        setReframeStatus(subjectTracks.length ? 'ready' : 'idle');
      }}
      onReframeMotion={(motion) => {
        setReframeMotion(motion);
        setReframePlans([]);
        setReframeCritics({});
        setResult(null);
        setReframeStatus(subjectTracks.length ? 'ready' : 'idle');
      }}
      onPlanReframe={buildReframePlans}
      onManualCrop={applyManualCrop}
    />
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Creator pipeline root missing.');
const convexUrl = import.meta.env.VITE_CONVEX_URL;
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;
createRoot(root).render(
  <StrictMode>
    {convex ? (
      <ConvexProvider client={convex}>
        <ConnectedCreator />
      </ConvexProvider>
    ) : (
      <CreatorPipeline creationStarted={false} caseflow={offlineCaseflow} offline />
    )}
  </StrictMode>,
);
