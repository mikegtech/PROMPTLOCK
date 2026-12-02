import { DEMO, type Health } from '../../../integration/contracts.ts';

export interface RecoveryBackend {
  read(): Promise<Health>;
  restore(expiresAt: number): Promise<{ awsRequestId?: string }>;
}

const disposableTags = {
  Project: 'PROMPTLOCK',
  Environment: 'showcase',
  Purpose: 'synthetic-recovery',
  Disposable: 'true',
};

export function createDynamoBackend(tableArn: string, region: string, profile: string): RecoveryBackend {
  const key = { pk: { S: DEMO.itemKey } };
  let sdk: ReturnType<typeof connect> | undefined;

  async function connect() {
    const [{ DynamoDBClient, GetItemCommand, ListTagsOfResourceCommand, UpdateItemCommand }, { fromIni }] = await Promise.all([
      import('@aws-sdk/client-dynamodb'),
      import('@aws-sdk/credential-provider-ini'),
    ]);
    const client = new DynamoDBClient({
      region,
      credentials: fromIni({ profile }),
      ignoreConfiguredEndpointUrls: true,
      maxAttempts: 1,
    });
    return { client, GetItemCommand, ListTagsOfResourceCommand, UpdateItemCommand };
  }

  async function verifyTarget() {
    try {
      const { client, ListTagsOfResourceCommand } = await (sdk ??= connect());
      const { Tags } = await client.send(new ListTagsOfResourceCommand({ ResourceArn: tableArn }), {
        abortSignal: AbortSignal.timeout(10_000),
      });
      const labels = new Map(Tags?.map(({ Key, Value }) => [Key, Value]));
      if (Object.entries(disposableTags).every(([key, value]) => labels.get(key) === value)) return;
    } catch {
      // Failed tag verification must stop before the write adapter dispatches.
    }
    throw new Error('RECOVERY_TARGET_UNVERIFIED');
  }

  return {
    async read() {
      await verifyTarget();
      const { client, GetItemCommand } = await (sdk ??= connect());
      const response = await client.send(new GetItemCommand({
        TableName: tableArn,
        Key: key,
        ConsistentRead: true,
        ProjectionExpression: '#state',
        ExpressionAttributeNames: { '#state': 'state' },
      }), { abortSignal: AbortSignal.timeout(10_000) });
      const state = response.Item?.state?.S;
      if (state !== 'degraded' && state !== 'healthy') throw new Error('RECOVERY_STATE_UNAVAILABLE');
      return state;
    },
    async restore(expiresAt) {
      await verifyTarget();
      const { client, UpdateItemCommand } = await (sdk ??= connect());
      await client.config.credentials();
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) throw new Error('APPROVAL_EXPIRED');
      const abortSignal = AbortSignal.timeout(Math.min(remaining, 10_000));
      const response = await client.send(new UpdateItemCommand({
        TableName: tableArn,
        Key: key,
        ConditionExpression: '#state = :degraded',
        UpdateExpression: 'SET #state = :healthy',
        ExpressionAttributeNames: { '#state': 'state' },
        ExpressionAttributeValues: { ':degraded': { S: 'degraded' }, ':healthy': { S: 'healthy' } },
      }), { abortSignal });
      return { awsRequestId: response.$metadata.requestId };
    },
  };
}
