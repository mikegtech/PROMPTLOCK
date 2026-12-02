import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type {
  Approval,
  ExecutionResult,
  Health,
  Incident,
  Investigation,
  ModelRecommendation,
  PublicPlan,
} from '../../../integration/contracts.ts';

const steps = ['Incident', 'Investigation', 'Approval', 'Recovery', 'Tamper', 'Denial'];
const changedItemKey = 'incident#unapproved-target';
const providers: Record<ModelRecommendation['provider'], string> = {
  bma: 'Bedrock Managed Agents',
  'bedrock-converse': 'Bedrock Converse',
  offline: 'Offline recommendation',
};
const messages: Record<string, string> = {
  DEMO_API_NOT_INTEGRATED: 'The console is ready. The demo service still needs to be connected.',
  UNAUTHORIZED: 'Enter the operator token configured for this demo.',
  APPROVAL_EXPIRED: 'The approval expired. Approve the exact action again.',
  APPROVAL_REPLAYED: 'This approval has already been used.',
  APPROVAL_INVALID: 'The submitted plan differs from the approved plan.',
};

type Pending = 'incident' | 'investigate' | 'approve' | 'execute' | 'tamper' | null;

async function demoRequest<T>(
  operation: string,
  options: { body?: object; token?: string; signal?: AbortSignal } = {},
): Promise<T> {
  const headers = new Headers({ accept: 'application/json' });
  if (options.body) headers.set('content-type', 'application/json');
  if (options.token) headers.set('authorization', `Bearer ${options.token}`);

  const response = await fetch(`/api/demo/${operation}`, {
    method: options.body ? 'POST' : 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    credentials: 'omit',
    cache: 'no-store',
    signal: options.signal,
  });
  const payload = await response.json();
  if (!response.ok) {
    const fallback = response.status === 401 || response.status === 403
      ? messages.UNAUTHORIZED
      : 'The demo service could not complete this request.';
    const message = payload && typeof payload.error === 'string' && Object.hasOwn(messages, payload.error)
      ? messages[payload.error]
      : fallback;
    throw new Error(message);
  }
  return payload as T;
}

function healthLabel(health: Health) {
  return health === 'healthy' ? 'Healthy' : 'Degraded';
}

function HealthPill({ state }: { state: Health }) {
  return <span className={`health health--${state}`}><i aria-hidden="true" />{healthLabel(state)}</span>;
}

function Panel({ title, meta, children }: { title: string; meta?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      <header className="panel-header"><h2>{title}</h2>{meta}</header>
      <div className="panel-body">{children}</div>
    </section>
  );
}

function PlanDetails({ plan }: { plan: PublicPlan }) {
  return (
    <dl className="plan-details" aria-label="Exact recovery plan">
      <div><dt>Action</dt><dd><code>{plan.action}</code></dd></div>
      <div><dt>Target</dt><dd><code>{plan.target}</code></dd></div>
      {Object.entries(plan.arguments).map(([name, value]) => (
        <div key={name}><dt>{name}</dt><dd><code>{String(value)}</code></dd></div>
      ))}
    </dl>
  );
}

function EvidencePanel({ incident, investigation }: {
  incident: Incident | null;
  investigation: Investigation | null;
}) {
  return (
    <aside aria-label="Investigation evidence">
      <Panel title="Evidence" meta={investigation && <span className="panel-count">{investigation.context.artifacts.length} artifacts</span>}>
        {incident ? (
          <dl className="scope">
            <div><dt>Application</dt><dd>{incident.appId}</dd></div>
            <div><dt>Release</dt><dd>{incident.releaseId}</dd></div>
          </dl>
        ) : null}
        {investigation ? (
          <>
            <dl className="scope evidence-source">
              <div><dt>Context transport</dt><dd>{investigation.context.transport === 'agentcore-gateway' ? 'AgentCore Gateway' : 'Local lookup'}</dd></div>
              <div><dt>Context backing</dt><dd>Pinned synthetic fixture</dd></div>
            </dl>
            <div className="artifacts">
              {investigation.context.artifacts.map((artifact) => (
                <details key={artifact.id} className="artifact">
                  <summary>
                    <span className="artifact-name">{artifact.id}</span>
                    <span className="artifact-meta">{artifact.kind}</span>
                    <code className="artifact-revision" title={artifact.sourceRevision}>{artifact.sourceRevision.length > 20 ? `${artifact.sourceRevision.slice(0, 12)}…` : artifact.sourceRevision}</code>
                  </summary>
                  <div className="artifact-detail">
                    <p>{artifact.content}</p>
                    <dl className="scope">
                      <div><dt>Revision</dt><dd>{artifact.sourceRevision}</dd></div>
                      <div><dt>Release</dt><dd>{artifact.releaseId}</dd></div>
                    </dl>
                  </div>
                </details>
              ))}
            </div>
          </>
        ) : <p className="muted small">Run the investigation to retrieve release-scoped context.</p>}
      </Panel>
    </aside>
  );
}

function RecoveryReceipt({ result }: { result: ExecutionResult }) {
  const simulated = result.mode === 'simulation';
  const verifiedAwsRecovery = !simulated && result.status === 'recovered' && result.after === 'healthy' && result.awsRequestId;
  return (
    <div className="recovery-receipt" role="status">
      <div className="receipt-copy">
        <div className="receipt-heading"><span className="receipt-icon" aria-hidden="true">✓</span><strong>{simulated ? 'Simulated recovery verified' : 'AWS recovery verified'}</strong></div>
        {result.before && result.after ? (
          <div className="health-transition">
            <HealthPill state={result.before} />
            <span aria-hidden="true">→</span>
            <HealthPill state={result.after} />
          </div>
        ) : null}
        {result.awsRequestId ? <p className="receipt-reference">AWS request <code>{result.awsRequestId}</code></p> : null}
        {simulated ? <p className="receipt-reference">Local state verified · no AWS write</p> : null}
      </div>
      {verifiedAwsRecovery && <img className="receipt-art" src="/images/locky-recovery-verified.webp" alt="" width={76} height={76} />}
    </div>
  );
}

function TamperResult({ result }: { result: ExecutionResult }) {
  const denied = result.status === 'denied' && !result.mutationAttempted;
  return (
    <div className={denied ? 'denial-receipt' : 'warning-receipt'} role="status" data-testid="tamper-result">
      <div className="receipt-copy">
        <div className="receipt-heading"><span className="receipt-icon" aria-hidden="true">{denied ? '×' : '!'}</span><strong>{denied ? 'Execution denied' : 'Denial could not be verified'}</strong></div>
        {result.reason && <p className="receipt-reference"><code>{result.reason}</code></p>}
        {denied && <p className="receipt-reference"><strong>0 mutation calls</strong> for the changed request</p>}
      </div>
      {denied && <img className="receipt-art" src="/images/locky-approval-denied.webp" alt="" width={76} height={76} />}
    </div>
  );
}

export function RecoveryConsole() {
  const [incident, setIncident] = useState<Incident | null>(null);
  const [investigation, setInvestigation] = useState<Investigation | null>(null);
  const [token, setToken] = useState('');
  const [approval, setApproval] = useState<Approval | null>(null);
  const [recovery, setRecovery] = useState<ExecutionResult | null>(null);
  const [changedPlan, setChangedPlan] = useState<PublicPlan | null>(null);
  const [tamperResult, setTamperResult] = useState<ExecutionResult | null>(null);
  const [pending, setPending] = useState<Pending>('incident');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    demoRequest<Incident>('incident', { signal: controller.signal })
      .then(setIncident)
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(problem(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setPending(null);
      });
    return () => controller.abort();
  }, []);

  async function perform(operation: Pending, action: () => Promise<void>) {
    setError('');
    setPending(operation);
    try {
      await action();
    } catch (failure) {
      setError(problem(failure));
    } finally {
      setPending(null);
    }
  }

  async function investigate() {
    if (!incident) return;
    await perform('investigate', async () => {
      setInvestigation(await demoRequest<Investigation>('investigate', {
        body: { incidentId: incident.incidentId },
        token: incident.investigationRequiresAuth ? token.trim() : undefined,
      }));
    });
  }

  async function approve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!investigation?.planDigest || !token.trim()) return;
    await perform('approve', async () => {
      setApproval(await demoRequest<Approval>('approve', {
        body: { jobId: investigation.jobId, planDigest: investigation.planDigest },
        token: token.trim(),
      }));
    });
  }

  async function execute(plan: PublicPlan, tampered = false) {
    if (!investigation || !approval || !token.trim()) return;
    await perform(tampered ? 'tamper' : 'execute', async () => {
      const result = await demoRequest<ExecutionResult>('execute', {
        body: { jobId: investigation.jobId, approvalId: approval.id, plan },
        token: token.trim(),
      });
      if (tampered) {
        setTamperResult(result);
        setToken('');
      } else {
        setRecovery(result);
        if (result.status === 'recovered' && result.after) {
          const nextState = result.after;
          setIncident((current) => current ? { ...current, state: nextState } : current);
        }
      }
    });
  }

  function changeTarget() {
    if (!investigation?.plan) return;
    setError('');
    const plan = investigation.plan;
    setChangedPlan({ ...plan, arguments: { ...plan.arguments, itemKey: changedItemKey } });
  }

  function tryAgain() {
    setError('');
    setRecovery(null);
    setApproval(null);
  }

  const plan = investigation?.plan;
  const recovered = recovery?.status === 'recovered';
  const denied = tamperResult?.status === 'denied' && !tamperResult.mutationAttempted;
  let activeStep = 0;
  if (pending === 'investigate' || (investigation && !investigation.plan)) activeStep = 1;
  if (investigation?.plan) activeStep = 2;
  if (approval) activeStep = 3;
  if (changedPlan) activeStep = 4;
  if (denied) activeStep = 5;

  return (
    <>
      <header className="site-header">
        <div className="frame header-layout">
          <div className="brand"><span className="brand-mark" aria-hidden="true" /><span>PROMPTLOCK</span></div>
          <span className="environment"><span aria-hidden="true" />{incident?.mode === 'aws-dynamodb' ? 'Live AWS · synthetic incident' : incident ? 'Simulation · synthetic incident' : 'Recovery console'}</span>
        </div>
      </header>
      <main className="frame" data-stage={steps[activeStep].toLowerCase()}>
        <section className="hero" aria-labelledby="demo-title">
          <div className="hero-copy">
            <h1 id="demo-title">When the prompt changes,<br /><em>the permission dies.</em></h1>
            <p>Investigate an incident. Approve one recovery. Then change the request.</p>
          </div>
          <div className="incident-card" aria-label="Incident status">
            <div>
              <h2>Synthetic service health</h2>
              <code className="incident-ref">{incident?.incidentId ?? (pending ? 'Reading target state…' : 'State unavailable')}</code>
            </div>
            {incident && <HealthPill state={incident.state} />}
          </div>
        </section>

        <ol className="workflow" aria-label="Recovery workflow">
          {steps.map((step, index) => (
            <li key={step} aria-current={activeStep === index ? 'step' : undefined} data-done={activeStep > index}>
              <i aria-hidden="true">{activeStep > index ? '✓' : ''}</i><span>{step}</span>
            </li>
          ))}
        </ol>

        <div className="dashboard">
          <div className="workspace">
            {error && <div className="transport-error" role="alert"><strong>Request unsuccessful</strong><p>{error}</p>
              {!incident && <button type="button" onClick={() => window.location.reload()} className="button button--secondary">Retry connection</button>}
            </div>}

            {!investigation && (
              <Panel title="Investigate the incident">
                <p className="body-copy">Read the release runbook and recommend a recovery for this service.</p>
                <form className={incident?.investigationRequiresAuth ? 'approval-form' : undefined} onSubmit={(event) => {
                  event.preventDefault();
                  void investigate();
                }}>
                  {incident?.investigationRequiresAuth && <div className="token-field">
                    <label htmlFor="investigation-token">Operator token</label>
                    <input id="investigation-token" type="password" value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" spellCheck={false} required />
                  </div>}
                  <button type="submit" className="button" disabled={pending !== null || !incident || (incident.investigationRequiresAuth && !token.trim())}>
                    {pending === 'investigate' ? 'Investigating…' : 'Investigate incident'} <span aria-hidden="true">↗</span>
                  </button>
                </form>
              </Panel>
            )}

            {investigation && (
              <Panel title="Investigation" meta={<span className="source-pill">{providers[investigation.recommendation.provider]}</span>}>
                <p className="recommendation">{investigation.recommendation.summary}</p>
                {investigation.recommendation.provider !== 'offline' && (
                  <div className="model-meta">
                    <code>{investigation.recommendation.model}</code>
                    {investigation.recommendation.invocationRef && <span>Invocation <code>{investigation.recommendation.invocationRef}</code></span>}
                  </div>
                )}
              </Panel>
            )}

            {plan && (
              <Panel title="Exact-action approval" meta={approval ? <span className="source-pill source-pill--success">{recovered ? 'Approval used' : 'Approved'}</span> : <span className="source-pill source-pill--approval">Operator required</span>}>
                <PlanDetails plan={plan} />
                {investigation.planDigest && <p className="plan-digest"><span className="label">Plan digest</span><code>{investigation.planDigest}</code></p>}
                {!approval ? (
                  <form className="approval-form" onSubmit={approve}>
                    <div className="token-field">
                      <label htmlFor="operator-token">Operator token</label>
                      <input id="operator-token" type="password" value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" spellCheck={false} required />
                    </div>
                    <button type="submit" className="button" disabled={pending !== null || !token.trim()}>{pending === 'approve' ? 'Approving…' : 'Approve exact action'}</button>
                  </form>
                ) : (
                  <div className="approval-footer">
                    <span className="muted small">Single-use{!recovered && <> · expires <time dateTime={new Date(approval.expiresAt).toISOString()}>{new Date(approval.expiresAt).toISOString().slice(11, 19)} UTC</time></>}</span>
                    {!recovery && <button type="button" className="button" disabled={pending !== null} onClick={() => void execute(plan)}>{pending === 'execute' ? 'Executing…' : 'Execute approved recovery'}</button>}
                  </div>
                )}
                {recovery && recovery.status !== 'recovered' && (
                  <div className="warning-receipt" role="status">
                    <strong>{recovery.status === 'denied' ? 'Recovery denied' : 'Recovery could not be verified'}</strong>
                    {recovery.reason && <p>{Object.hasOwn(messages, recovery.reason) ? messages[recovery.reason] : recovery.reason}</p>}
                    <button type="button" className="button button--secondary" disabled={pending !== null} onClick={tryAgain}>Return to approval</button>
                  </div>
                )}
              </Panel>
            )}
          </div>

          <div className="evidence-column">
            {recovered && (
              <Panel title="Recovery and tamper test">
                <RecoveryReceipt result={recovery} />
                {!changedPlan && <button type="button" className="button button--secondary tamper-button" onClick={changeTarget}>Change target <span aria-hidden="true">→</span></button>}
                {changedPlan && investigation?.plan && (
                  <div className="tamper-details">
                    <p className="small">Same approval. Different item key.</p>
                    <dl className="diff" aria-label="Changed request">
                      <div><dt>Approved</dt><dd><code>{String(investigation.plan.arguments.itemKey)}</code></dd></div>
                      <div><dt>Changed</dt><dd><code>{String(changedPlan.arguments.itemKey)}</code></dd></div>
                    </dl>
                    {!tamperResult && <button type="button" className="button button--danger" disabled={pending !== null} onClick={() => void execute(changedPlan, true)}>{pending === 'tamper' ? 'Checking approval…' : 'Submit changed request'}</button>}
                    {tamperResult && <TamperResult result={tamperResult} />}
                  </div>
                )}
              </Panel>
            )}
            <EvidencePanel incident={incident} investigation={investigation} />
          </div>
        </div>
      </main>
    </>
  );
}

function problem(failure: unknown) {
  if (failure instanceof TypeError || failure instanceof SyntaxError) return 'The demo service is unavailable. Check the local server and try again.';
  return failure instanceof Error ? failure.message : 'The request could not be completed.';
}
