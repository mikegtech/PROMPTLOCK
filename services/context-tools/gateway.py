"""Read the pinned demo context through a SigV4 AgentCore Gateway."""

import argparse
import json
import os
import re
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

import boto3
from botocore.auth import SigV4Auth
from botocore.awsrequest import AWSRequest

PROTOCOL_VERSION = '2025-03-26'
TOOLS = frozenset({'context_search', 'runbook_resolve', 'release_inspect'})
MAX_REPLY_BYTES = 128 * 1024


class GatewayError(Exception):
    """A sanitized failure safe for public-facing logs."""


class ToolRejected(GatewayError):
    """The gateway returned a tool-level failure."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def validate_url(url, region):
    parts = urlsplit(url)
    hostname = rf'[a-z0-9][a-z0-9-]*\.gateway\.bedrock-agentcore\.{re.escape(region)}\.amazonaws\.com'
    if (
        parts.scheme != 'https' or not re.fullmatch(hostname, parts.netloc)
        or parts.path != '/mcp' or parts.query or parts.fragment
    ):
        raise GatewayError('INVALID_GATEWAY_URL')


def decode_message(response, request_id):
    if response.headers.get_content_type() != 'text/event-stream':
        data = response.read(MAX_REPLY_BYTES + 1)
        if len(data) > MAX_REPLY_BYTES:
            raise GatewayError('GATEWAY_RESPONSE_TOO_LARGE')
        return json.loads(data)

    fields = []
    received = 0
    while line := response.readline(MAX_REPLY_BYTES + 1):
        received += len(line)
        if received > MAX_REPLY_BYTES:
            raise GatewayError('GATEWAY_RESPONSE_TOO_LARGE')
        if line.startswith(b'data:'):
            fields.append(line[5:].strip())
        elif not line.strip() and fields:
            message = json.loads(b'\n'.join(fields))
            if isinstance(message, dict) and message.get('id') == request_id:
                return message
            fields.clear()
    raise GatewayError('GATEWAY_NO_RESPONSE')


class Gateway:
    def __init__(self, url, region, credentials):
        validate_url(url, region)
        self.url = url
        self.signer = SigV4Auth(credentials, 'bedrock-agentcore', region)
        self.opener = build_opener(NoRedirect())
        self.session_id = None
        self.request_id = 0

    def request(self, method, params=None):
        self.request_id += 1
        notification = method.startswith('notifications/')
        message = {'jsonrpc': '2.0', 'method': method}
        if not notification:
            message['id'] = self.request_id
        if params is not None:
            message['params'] = params
        data = json.dumps(message).encode()
        headers = {'Accept': 'application/json, text/event-stream', 'Content-Type': 'application/json'}
        if method != 'initialize':
            headers['MCP-Protocol-Version'] = PROTOCOL_VERSION
        if self.session_id:
            headers['Mcp-Session-Id'] = self.session_id

        signed = AWSRequest(method='POST', url=self.url, data=data, headers=headers)
        self.signer.add_auth(signed)
        request = Request(self.url, data=data, headers=dict(signed.headers), method='POST')
        try:
            with self.opener.open(request, timeout=8) as response:
                if method == 'initialize':
                    self.session_id = response.headers.get('Mcp-Session-Id')
                if notification:
                    return None
                reply = decode_message(response, self.request_id)
        except HTTPError as error:
            raise GatewayError(f'GATEWAY_HTTP_{error.code}') from None
        if not isinstance(reply, dict) or reply.get('jsonrpc') != '2.0' or reply.get('id') != self.request_id:
            raise GatewayError('INVALID_GATEWAY_RESPONSE')
        if 'error' in reply and method == 'tools/call':
            raise ToolRejected('TOOL_REJECTED')
        if 'error' in reply or not isinstance(reply.get('result'), dict):
            raise GatewayError('GATEWAY_RPC_FAILED')
        return reply['result']

    def initialize(self):
        result = self.request('initialize', {
            'protocolVersion': PROTOCOL_VERSION,
            'capabilities': {},
            'clientInfo': {'name': 'promptlock-context', 'version': '1.0.0'},
        })
        if result.get('protocolVersion') != PROTOCOL_VERSION:
            raise GatewayError('GATEWAY_PROTOCOL_MISMATCH')
        self.request('notifications/initialized')

    def discover_tools(self):
        listing = self.request('tools/list', {})
        tools = listing.get('tools')
        if not isinstance(tools, list) or len(tools) != len(TOOLS) or listing.get('nextCursor'):
            raise GatewayError('UNEXPECTED_TOOL_SET')
        names = [tool.get('name', '') if isinstance(tool, dict) else '' for tool in tools]
        parsed = [name.split('___') if isinstance(name, str) else [] for name in names]
        if any(len(parts) != 2 or not re.fullmatch(r'[A-Za-z0-9-]+', parts[0]) for parts in parsed):
            raise GatewayError('UNEXPECTED_TOOL_SET')
        if {parts[1] for parts in parsed} != TOOLS or len({parts[0] for parts in parsed}) != 1:
            raise GatewayError('UNEXPECTED_TOOL_SET')
        return {name: '___'.join((target, name)) for target, name in parsed}

    def call(self, name, scope):
        result = self.request('tools/call', {'name': name, 'arguments': scope})
        if result.get('isError') is True:
            raise ToolRejected('TOOL_REJECTED')
        if isinstance(result.get('structuredContent'), dict):
            return result['structuredContent']
        blocks = result.get('content')
        if not isinstance(blocks, list) or len(blocks) != 1 or not isinstance(blocks[0], dict):
            raise GatewayError('INVALID_TOOL_RESPONSE')
        if blocks[0].get('type') != 'text' or not isinstance(blocks[0].get('text'), str):
            raise GatewayError('INVALID_TOOL_RESPONSE')
        value = json.loads(blocks[0]['text'])
        if not isinstance(value, dict):
            raise GatewayError('INVALID_TOOL_RESPONSE')
        return value


def retrieve(gateway, fixture, verify_denials=False):
    gateway.initialize()
    tools = gateway.discover_tools()
    scope = {key: fixture[key] for key in ('appId', 'releaseId')}
    revision = fixture['sourceRevision']
    approved = [
        {
            **scope,
            'sourceRevision': revision,
            'classification': 'public',
            **{key: item[key] for key in ('id', 'kind', 'content')},
        }
        for item in fixture['artifacts']
    ]
    release = gateway.call(tools['release_inspect'], scope)
    expected_release = {
        **scope, 'sourceRevision': revision, 'provider': 'synthetic-fixture',
        'published': True, 'deployed': False,
    }
    if release != expected_release:
        raise GatewayError('GATEWAY_RELEASE_MISMATCH')

    context = gateway.call(tools['context_search'], scope).get('results')
    runbook = gateway.call(tools['runbook_resolve'], scope).get('results')
    if context != approved or runbook != [item for item in approved if item['kind'] == 'runbook']:
        raise GatewayError('GATEWAY_CONTEXT_MISMATCH')

    evidence = {
        'protocolVersion': PROTOCOL_VERSION,
        'tools': sorted(tools.values()),
        'context': {'transport': 'agentcore-gateway', 'artifacts': context},
        'release': release,
    }
    if verify_denials:
        denials = {}
        for key, value in [('appId', 'unapproved-app'), ('releaseId', 'unapproved-release')]:
            try:
                gateway.call(tools['runbook_resolve'], {**scope, key: value})
            except ToolRejected:
                denials[key] = True
            else:
                raise GatewayError('GATEWAY_SCOPE_DENIAL_MISSING')
        evidence['denials'] = denials
    return evidence


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify-denials', action='store_true', help='Check wrong app and release rejection')
    args = parser.parse_args()
    profile = os.environ.get('AWS_PROFILE', 'showcase')
    region = os.environ.get('AWS_REGION') or os.environ.get('AWS_DEFAULT_REGION') or 'us-east-1'
    url = os.environ.get('AGENTCORE_GATEWAY_URL', '')
    try:
        validate_url(url, region)
        session = boto3.Session(profile_name=profile, region_name=region)
        credentials = session.get_credentials().get_frozen_credentials()
        fixture = json.loads((Path(__file__).parent / 'src' / 'pinned-demo.json').read_text(encoding='utf-8'))
        result = retrieve(Gateway(url, region, credentials), fixture, args.verify_denials)
    except GatewayError as error:
        print(str(error), file=sys.stderr)
        return 1
    except Exception as error:
        print(f'GATEWAY_READ_FAILED ({type(error).__name__})', file=sys.stderr)
        return 1
    print(json.dumps(result))
    return 0


if __name__ == '__main__':
    sys.exit(main())
