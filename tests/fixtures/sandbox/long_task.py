"""Fixed terminal-session experiment. No network or host files are used."""
import argparse
import json
import os
import time
import uuid
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('--seconds', type=float, default=120)
parser.add_argument('--interval', type=float, default=5)
args = parser.parse_args()
if not 0 < args.seconds <= 600 or not 0 < args.interval <= 60:
    parser.error('seconds/interval out of range')
run_id = str(uuid.uuid4())
started = time.monotonic()
print(json.dumps({'event': 'started', 'runId': run_id, 'pid': os.getpid()}), flush=True)
while time.monotonic() - started < args.seconds:
    time.sleep(min(args.interval, max(0, args.seconds - (time.monotonic() - started))))
    print(json.dumps({'event': 'progress', 'runId': run_id, 'elapsed': round(time.monotonic() - started, 2)}), flush=True)
Path('long-result.json').write_text(json.dumps({'status': 'completed', 'runId': run_id, 'pid': os.getpid()}), encoding='utf-8')
print(json.dumps({'event': 'completed', 'runId': run_id}), flush=True)
