import { DEMO, type Health } from '../../../integration/contracts.ts';

export interface RecoveryBackend {
  read(): Promise<Health>;
  restore(expiresAt: number): Promise<{ awsRequestId?: string }>;
}

export function createDynamoBackend(tableArn: string, region: string, profile: string): RecoveryBackend {
  const key = { pk: { S: DEMO.itemKey } };
  let sdk: ReturnType<typeof connect> | undefined;

  async function connect() {
    const [{ DynamoDBClient, GetItemCommand, UpdateItemCommand }, { fromIni }] = await Promise.all([
      import('@aws-sdk/client-dynamodb'),
      import('@aws-sdk/credential-provider-ini'),
    ]);
    const client = new DynamoDBClient({
      region,
      credentials: fromIni({ profile }),
      ignoreConfiguredEndpointUrls: true,
      maxAttempts: 1,
    });
    return { client, GetItemCommand, UpdateItemCommand };
  }

  return {
    async read() {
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
      const { client, UpdateItemCommand } = await (sdk ??= connect());
      await client.config.credentials();
      if (expiresAt <= Date.now()) throw new Error('APPROVAL_EXPIRED');
      const response = await client.send(new UpdateItemCommand({
        TableName: tableArn,
        Key: key,
        ConditionExpression: '#state = :degraded',
        UpdateExpression: 'SET #state = :healthy',
        ExpressionAttributeNames: { '#state': 'state' },
        ExpressionAttributeValues: { ':degraded': { S: 'degraded' }, ':healthy': { S: 'healthy' } },
      }), { abortSignal: AbortSignal.timeout(10_000) });
      return { awsRequestId: response.$metadata.requestId };
    },
  };
}
