export type ArtifactKind = 'knowledge' | 'runbook';
export type Classification = 'public' | 'internal' | 'restricted';
export interface ApprovedArtifact {
  id: string;
  kind: ArtifactKind;
  appId: string;
  releaseId: string;
  sourceRevision: string;
  classification: Classification;
  published: boolean;
  content: string;
}
export interface TrustedCaller {
  tenantId: string;
  allowedAppIds: readonly string[];
  maxClassification: 'public' | 'internal';
}
export interface ContextQuery {
  appId: string;
  releaseId: string;
  kind?: ArtifactKind;
  search?: string;
}
const maxClass: Record<Classification, number> = { public: 0, internal: 1, restricted: 2 };
export function resolveApprovedContext(
  caller: TrustedCaller,
  query: ContextQuery,
  artifacts: readonly ApprovedArtifact[],
): ApprovedArtifact[] {
  if (!query.appId || !query.releaseId) throw new Error('SCOPE_REQUIRED');
  if (!caller.allowedAppIds.includes(query.appId)) throw new Error('UNAUTHORIZED_APPLICATION');
  const term = (query.search ?? '').toLowerCase().trim();
  return artifacts.filter((item) =>
    item.published &&
    item.appId === query.appId &&
    item.releaseId === query.releaseId &&
    maxClass[item.classification] <= maxClass[caller.maxClassification] &&
    (!query.kind || query.kind === item.kind) &&
    (!term || `${item.id} ${item.content}`.toLowerCase().includes(term))
  );
}
