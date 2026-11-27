export type EvidenceKind =
  | "DIRECT"
  | "PARTIAL"
  | "HEARSAY"
  | "COVER_STORY"
  | "PHYSICAL_CLUE";

export interface Room {
  id: string;
  name: string;
  description: string;
  adjacent: string[];
  x: number;
  y: number;
}

export interface SuspectProfile {
  id: string;
  name: string;
  role: string;
  color: string;
  signature_item: string;
  trait: string;
}

export interface MemoryItem {
  id: string;
  kind: EvidenceKind;
  time_slot: string;
  subject_id: string;
  room_id: string;
  detail: string;
  confidence: "high" | "medium" | "low" | "retracted";
  source_id?: string | null;
  assumed_subject_id?: string | null;
  contradicted_by?: string | null;
  is_true: boolean;
}

export interface PhysicalClue {
  id: string;
  title: string;
  room_id: string;
  time_slot: string;
  description: string;
  fact_type:
    | "cover_breaker"
    | "misid_breaker"
    | "alibi_corroboration"
    | "weapon_trace"
    | "red_herring";
  target_suspect_id: string;
  breaks_memory_id?: string | null;
  related_item?: string | null;
}

export interface CaseData {
  seed: number;
  title: string;
  victim: string;
  culprit_id: string;
  framed_innocent_id: string;
  partial_witness_id: string;
  hearsay_witness_id: string;
  corroborator_id: string;
  murder_weapon: string;
  murder_room: string;
  murder_time: string;
  fake_alibi_room: string;
  rooms: Room[];
  suspects: SuspectProfile[];
  clues: PhysicalClue[];
  private_memories: Record<string, MemoryItem[]>;
  solution_proof: string[];
}

export interface BeliefUpdate {
  memory_id: string;
  new_confidence: "high" | "medium" | "low" | "retracted";
  reason: string;
}

export interface WorldAction {
  type: string;
  target?: string | null;
}

export interface AgentTurnOutput {
  reasoning_tag: string;
  cited_memory_ids: string[];
  belief_update: BeliefUpdate | null;
  suspicion_scores: Record<string, number>;
  world_action: WorldAction;
  dialogue: string;
}

export interface RewardBreakdown {
  format_score: number;
  grounding_score: number;
  epistemic_score: number;
  revision_score: number;
  strategy_score: number;
  total_reward: number;
  notes: string[];
}

export interface TurnRecord {
  turn: number;
  phase: string;
  speaker_id: string;
  listener_id: string | null;
  room_id: string;
  question: string;
  presented_clue_id: string | null;
  output: AgentTurnOutput;
  reward: RewardBreakdown;
  positions: Record<string, string>;
  suspicion_matrix: Record<string, Record<string, number>>;
  discovered_clues: string[];
}

export interface EpisodeReplay {
  case_seed: number;
  policy_name: string;
  variant_label: string;
  case: CaseData;
  turns: TurnRecord[];
  votes: Record<string, string>;
  accused_id: string;
  killer_caught: boolean;
  mean_reward: number;
}

export interface ReplayBundle {
  seed: number;
  title: string;
  rl_grpo: EpisodeReplay;
  base_slm: EpisodeReplay;
  butterfly_direct: EpisodeReplay;
}
