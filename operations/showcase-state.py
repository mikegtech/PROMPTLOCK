"""Check or re-arm the dedicated, tagged PROMPTLOCK incident for a rehearsal."""

import argparse
import re
import sys

import boto3
from botocore.exceptions import ClientError

REQUIRED_TAGS = {
    'Project': 'PROMPTLOCK',
    'Environment': 'showcase',
    'Purpose': 'synthetic-recovery',
    'Disposable': 'true',
}
KEY = {'pk': {'S': 'incident#showcase-health'}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--table', default='promptlock-demo-hackathon')
    parser.add_argument('--region', default='us-east-1')
    parser.add_argument('--reset', action='store_true', help='Explicitly re-arm the healthy synthetic row')
    args = parser.parse_args()
    if not re.fullmatch(r'promptlock-demo-[a-z0-9-]+', args.table):
        parser.error('A disposable PROMPTLOCK table name is required')
    client = boto3.Session(profile_name='showcase', region_name=args.region).client('dynamodb')
    try:
        table = client.describe_table(TableName=args.table)['Table']
        tags = {tag['Key']: tag['Value'] for tag in client.list_tags_of_resource(ResourceArn=table['TableArn'])['Tags']}
        if any(tags.get(key) != value for key, value in REQUIRED_TAGS.items()):
            raise SystemExit('Target lacks the required showcase tags')
        if table['KeySchema'] != [{'AttributeName': 'pk', 'KeyType': 'HASH'}] or table['AttributeDefinitions'] != [{'AttributeName': 'pk', 'AttributeType': 'S'}]:
            raise SystemExit('Unexpected showcase table schema')
        item = client.get_item(TableName=args.table, Key=KEY, ConsistentRead=True).get('Item', {})
        state = item.get('state', {}).get('S')
        if state not in {'healthy', 'degraded'}:
            raise SystemExit('Synthetic incident row is missing or has an invalid state')
        if args.reset and state == 'healthy':
            client.update_item(
                TableName=args.table, Key=KEY,
                ConditionExpression='#state = :healthy',
                UpdateExpression='SET #state = :degraded',
                ExpressionAttributeNames={'#state': 'state'},
                ExpressionAttributeValues={':healthy': {'S': 'healthy'}, ':degraded': {'S': 'degraded'}},
            )
            state = client.get_item(TableName=args.table, Key=KEY, ConsistentRead=True).get('Item', {}).get('state', {}).get('S')
            if state != 'degraded':
                raise SystemExit('Could not verify rehearsal state')
        print(f'Showcase incident state: {state}')
    except ClientError as error:
        print(f'Showcase state operation failed ({error.response["Error"]["Code"]})', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
