"""Bounded file transfer protocol, executed only inside Docker."""
import base64
import hashlib
import json
import pathlib
import sys

request = json.load(sys.stdin)
root = pathlib.Path('/workspace').resolve()
limit = request['maxFileBytes']


def locate(value):
    path = pathlib.Path(value).resolve()
    if not path.is_relative_to(root) or path == root:
        raise ValueError('path outside workspace')
    return path


if request['op'] == 'write':
    for item in request['files']:
        path = locate(item['path'])
        data = base64.b64decode(item['data'], validate=True)
        if len(data) > limit:
            raise ValueError('file too large')
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists() and not path.is_file():
            raise ValueError('destination is not a regular file')
        locate(str(path)).write_bytes(data)
    print(json.dumps({'success': True}))
else:
    path = locate(request['path'])
    if not path.is_file() or path.stat().st_size > limit:
        raise ValueError('not a bounded regular file')
    data = path.read_bytes()
    if len(data) > limit:
        raise ValueError('file grew beyond limit')
    print(json.dumps({
        'data': base64.b64encode(data).decode(),
        'size': len(data),
        'sha256': hashlib.sha256(data).hexdigest(),
    }))
