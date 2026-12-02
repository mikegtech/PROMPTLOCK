export const DEMO = {
  incidentId: 'showcase-health',
  appId: 'showcase-approval',
  releaseId: 'hackathon-v1',
  action: 'demo.restore_healthy',
  itemKey: 'incident#showcase-health',
} as const;

export type Health = 'degraded' | 'healthy';
export type ExecutionMode = 'aws-dynamodb' | 'simulation';
export type InvestigationProvider = 'bma' | 'bedrock-converse' | 'offline';
export type ContextTransport = 'agentcore-gateway' | 'local-fixture';

export interface Incident {
  incidentId: string;
  appId: string;
  releaseId: string;
  state: Health;
  mode: ExecutionMode;
  target: string;
  investigationRequiresAuth: boolean;
}

export interface Evidence {
  id: string;
  kind: 'knowledge' | 'runbook';
  content: string;
  sourceRevision: string;
  releaseId: string;
}

export interface ModelRecommendation {
  provider: InvestigationProvider;
  model: string;
  summary: string;
  recommendedAction: typeof DEMO.action | 'none';
  invocationRef?: string;
}

export interface PublicPlan {
  incidentId: string;
  action: string;
  target: string;
  arguments: Record<string, string | number | boolean>;
}

export interface Investigation {
  jobId: string;
  status: 'complete';
  recommendation: ModelRecommendation;
  context: { transport: ContextTransport; artifacts: Evidence[] };
  plan: PublicPlan | null;
  planDigest: string | null;
}

export interface Approval {
  id: string;
  expiresAt: number;
  planDigest: string;
}

export interface ExecutionResult {
  status: 'recovered' | 'denied' | 'failed';
  mode: ExecutionMode;
  mutationAttempted: boolean;
  reason?: string;
  before?: Health;
  after?: Health;
  awsRequestId?: string;
}
