#!/usr/bin/env python3
"""Read-only RPC check of the published ABI/deployment against Monad testnet."""
import json
import os
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[2]
DEPLOYMENT = json.loads((ROOT / 'packages/shared/abi/deployment.json').read_text())
RPC = 'https://testnet-rpc.monad.xyz'
CAST = shutil.which('cast') or str(Path.home() / '.foundry/bin/cast')


def rpc(method, params):
    payload = json.dumps({'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params})
    # The public RPC rejects Python urllib's default transport; curl matches cast.
    output = subprocess.check_output([
        'curl', '--fail', '--silent', '--show-error', '--max-time', '15',
        '-H', 'Content-Type: application/json', '--data-binary', '@-', RPC,
    ], input=payload, text=True)
    result = json.loads(output)
    if 'error' in result:
        raise RuntimeError(result['error'])
    return result['result']


def call(signature, *args):
    selector = subprocess.check_output([CAST, 'sig', signature], text=True).strip()
    data = selector + ''.join(f'{value:064x}' for value in args)
    return bytes.fromhex(rpc('eth_call', [{'to': DEPLOYMENT['address'], 'data': data}, 'latest'])[2:])


def number(data, index=0):
    return int.from_bytes(data[32 * index:32 * (index + 1)], 'big')


assert int(rpc('eth_chainId', []), 16) == DEPLOYMENT['chainId'] == 10143
receipt = rpc('eth_getTransactionReceipt', [DEPLOYMENT['txHash']])
assert receipt and int(receipt['status'], 16) == 1
assert receipt['contractAddress'].lower() == DEPLOYMENT['address'].lower()
assert int(receipt['blockNumber'], 16) == DEPLOYMENT['deployBlock']
assert len(rpc('eth_getCode', [DEPLOYMENT['address'], 'latest'])) > 2
assert number(call('marketCount()')) == 2
admin = number(call('admin()'))
assert admin == int(receipt['from'], 16)
meter = int(os.environ.get('METER_ADDRESS', hex(admin)), 16)
automation = int(os.environ.get('AUTOMATION_ADDRESS', hex(admin)), 16)
assert number(call('meters(address)', meter)) == 1
assert number(call('automation()')) == automation
for market, kind in zip(DEPLOYMENT['markets'], (0, 3)):
    data = call('markets(uint256)', market['id'])
    offset = number(data)
    length = number(data[offset:])
    name = data[offset + 32:offset + 32 + length].decode()
    assert name == market['name']
    assert number(data, 1) == kind and number(data, 2) == admin
    assert [number(data, i) for i in range(3, 7)] == [10**15, 20_000, 4 * 10**14, 3 * 10**15]
    assert number(call('price(uint256)', market['id'])) == 3 * 10**15
    assert number(call('pools(uint256)', market['id'])) == 0
abi = json.loads((ROOT / 'packages/shared/abi/GunesPayi.json').read_text())
artifact = json.loads((ROOT / 'contracts/out/GunesPayi.sol/GunesPayi.json').read_text())
assert isinstance(abi, list) and abi == artifact['abi']
print(f"PASS: chain 10143, deploy receipt/block, bytecode, two named markets, prices, admin, meter, automation, ABI ({len(abi)} entries)")
print(f"https://testnet.monadvision.com/address/{DEPLOYMENT['address']}")
