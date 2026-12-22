export type AskLang = 'en' | 'zh';
export type OverallStance = 'bullish' | 'neutral' | 'bearish' | 'conditional';
export type ImpactHorizon = 'short_term' | 'mid_term' | 'long_term';

export interface KolProfile {
  handle: string;
  display_name: string;
  avatar_url?: string;
  profile?: string;
  track_id?: string;
  track?: string;
  track_en?: string;
}

export interface AskRunRequest {
  question: string;
  kol_handles?: string[];
  lang?: AskLang;
  stream?: boolean;
}

export interface TurnRecord {
  round: number;
  handle: string;
  display_name?: string;
  avatar_url?: string;
  content: string;
}

export interface KolPosition {
  handle: string;
  display_name?: string;
  avatar_url?: string;
  stance: OverallStance;
  stance_label?: string;
  summary: string;
}

export interface DivergenceItem {
  topic: string;
  sides: string;
}

export interface StageImpact {
  horizon: ImpactHorizon;
  impact: string;
}

export interface Citation {
  title: string;
  url: string;
  source?: string;
  published_at?: string;
}

export interface StructuredReportV2 {
  schema_version: 2;
  lang?: AskLang;
  facts_as_of?: string;
  overall_stance: OverallStance;
  conclusion: string;
  kol_positions: KolPosition[];
  consensus: string[];
  divergences?: DivergenceItem[];
  stage_impacts?: StageImpact[];
  facts_and_evidence?: string[];
  catalysts_and_signals?: string[];
  risks_and_falsifiers?: string[];
  assumptions_and_unknowns?: string[];
  citations?: Citation[];
  disclaimer?: string;
}

export interface RunRecord {
  run_id: string;
  request_id: string;
  status: 'completed' | 'failed' | 'running';
  question: string;
  lang: AskLang;
  facts_as_of?: string;
  latency_ms?: number;
  kols: KolProfile[];
  turns: TurnRecord[];
  report?: StructuredReportV2;
  markdown?: string;
}

export interface AskSSEEventMap {
  'run.started': { run_id: string; request_id: string; lang: AskLang; facts_as_of?: string };
  'panel.ready': { run_id: string; kols: KolProfile[] };
  'turn.started': { round: number; handle: string; display_name?: string; avatar_url?: string };
  'turn.completed': TurnRecord;
  'stage.started': { stage: string };
  'report.ready': { run_id: string; facts_as_of?: string; report: StructuredReportV2; markdown?: string };
  'run.completed': { run_id: string; request_id: string; status: 'completed'; latency_ms?: number; run_url?: string; cached?: boolean };
  'run.failed': { run_id?: string; code?: string; message: string; retryable?: boolean };
}

export type AskSSEEventName = keyof AskSSEEventMap;
