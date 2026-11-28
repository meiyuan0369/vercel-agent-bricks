"""Requires input AFTER a fresh random challenge was printed."""
import json
import os
import secrets
import sys
import uuid
from pathlib import Path

run_id, challenge = str(uuid.uuid4()), str(secrets.randbelow(900000) + 100000)
print(json.dumps({'event': 'waiting_for_input', 'runId': run_id, 'pid': os.getpid(), 'challenge': challenge}), flush=True)
try:
    answer = input('Reply CONFIRM followed by the challenge: ')
except EOFError:
    print('STDIN_CLOSED: an interactive session is required', file=sys.stderr, flush=True)
    raise SystemExit(3)
if answer.strip() != 'CONFIRM ' + challenge:
    print('INCORRECT_CHALLENGE', file=sys.stderr, flush=True)
    raise SystemExit(4)
Path('interactive-result.json').write_text(json.dumps({'status': 'completed', 'runId': run_id, 'pid': os.getpid()}), encoding='utf-8')
print(json.dumps({'event': 'completed', 'runId': run_id}), flush=True)
