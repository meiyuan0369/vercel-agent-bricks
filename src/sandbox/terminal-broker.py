"""Bounded pipe sessions inside an existing unprivileged Docker container.

Python stdlib process plumbing; this is application code, not a Vercel daemon.
The short-lived client talks to a container-local Unix socket. The broker owns
stdin/output/process groups and survives the Windows application's restart.
"""
import codecs
import fcntl
import hashlib
import json
import os
import signal
import socket
import socketserver
import subprocess
import sys
import threading
import time

SOCKET = '/tmp/agent-terminal-v1.sock'
JOURNAL = '/tmp/agent-terminal-v1.json'
MAX_LOG = 1024 * 1024
MAX_JOBS = 32
LOCK = threading.RLock()
JOBS = {}


def save():
    # Keep start identities if the broker itself dies: never replay their side
    # effects just because a caller retries the same start request.
    rows = {key: {'signature': j['signature'], 'id': key, 'status': 'lost',
                  'createdAt': j['createdAt'], 'deadlineAt': j['deadlineAt']}
            for key, j in JOBS.items()}
    temp = JOURNAL + '.new'
    with open(temp, 'w') as f:
        json.dump(rows, f)
    os.replace(temp, JOURNAL)


def stop(j, status):
    if j['status'] != 'running':
        return
    j['status'] = status
    # The leader may have exited while a descendant still owns an output pipe.
    try:
        os.killpg(j['process'].pid, signal.SIGTERM)
    except ProcessLookupError:
        pass
    def kill_later():
        time.sleep(0.5)
        try:
            os.killpg(j['process'].pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
    threading.Thread(target=kill_later, daemon=True).start()


def capture(j):
    p = j['process']
    try:
        while True:
            chunk = os.read(p.stdout.fileno(), 8192)
            if not chunk:
                break
            with LOCK:
                j['totalBytes'] += len(chunk)
                j['output'] = (j['output'] + chunk)[-MAX_LOG:]
                if j['totalBytes'] > 8 * MAX_LOG:
                    stop(j, 'output-limit')
        code = p.wait()
        with LOCK:
            j['exitCode'] = code
            if j['status'] == 'running':
                j['status'] = 'exited'
            j['finishedAt'] = time.time()
    finally:
        p.stdout.close()
        with LOCK:
            if p.stdin and not p.stdin.closed:
                p.stdin.close()


def monitor():
    while True:
        time.sleep(0.2)
        with LOCK:
            for j in JOBS.values():
                if j['status'] == 'running' and time.time() >= j['deadlineAt']:
                    stop(j, 'timed-out')


def view(j, cursor=0, limit=16000):
    if j['status'] == 'lost':
        return {'id': j['id'], 'status': 'lost', 'success': False,
                'message': '进程管理服务已重启；旧进程状态未知，禁止自动重放。'}
    start = j['totalBytes'] - len(j['output'])
    at = min(max(cursor, start), j['totalBytes'])
    chunk = j['output'][max(0, at - start):max(0, at - start) + limit]
    end = at + len(chunk)
    # Avoid cutting UTF-8 characters at the page boundary.
    if end < j['totalBytes']:
        decoder = codecs.getincrementaldecoder('utf-8')(errors='replace')
        decoder.decode(chunk, final=False)
        unfinished, _ = decoder.getstate()
        if unfinished:
            chunk = chunk[:-len(unfinished)]
        end = at + len(chunk)
    return {'id': j['id'], 'status': j['status'], 'pid': j['process'].pid,
            'createdAt': j['createdAt'], 'deadlineAt': j['deadlineAt'],
            'finishedAt': j.get('finishedAt'), 'exitCode': j['exitCode'],
            'stdinOpen': not j['process'].stdin.closed and j['status'] == 'running',
            'output': chunk.decode('utf-8', errors='replace'), 'nextCursor': end,
            'totalBytes': j['totalBytes'], 'droppedBytes': max(0, start - cursor),
            'hasMore': end < j['totalBytes'], 'outputStream': 'stdout+stderr',
            'terminationConfirmed': j['exitCode'] is not None,
            'success': None if j['status'] == 'running' else j['status'] == 'exited' and j['exitCode'] == 0,
            'pending': j['status'] == 'running'}


def dispatch(req):
    op = req['op']
    with LOCK:
        if op == 'list':
            return {'sessions': [view(j, j.get('totalBytes', 0)) for j in JOBS.values()]}
        if op == 'start':
            if not isinstance(req['timeoutSeconds'], int) or not 1 <= req['timeoutSeconds'] <= 600:
                raise ValueError('invalid process deadline')
            if not isinstance(req['command'], str) or not 0 < len(req['command']) <= 64000:
                raise ValueError('invalid command')
            key = req['key']
            signature = hashlib.sha256(json.dumps([req['command'], req['timeoutSeconds']], ensure_ascii=False).encode()).hexdigest()
            if key in JOBS:
                if JOBS[key]['signature'] != signature:
                    raise ValueError('start identity reused with different input')
                return view(JOBS[key])
            if sum(j['status'] == 'running' for j in JOBS.values()) >= 4:
                raise ValueError('最多同时运行4个终端进程')
            if len(JOBS) >= MAX_JOBS:
                raise ValueError('本容器已达到32个会话记录上限；先导出产物，再重建沙箱')
            now = time.time()
            j = {'id': key, 'signature': signature, 'status': 'lost',
                 'createdAt': now, 'deadlineAt': now + req['timeoutSeconds']}
            JOBS[key] = j
            save()  # Intent before side effect, even if spawn or response fails.
            p = subprocess.Popen(['bash', '-lc', req['command']], cwd='/workspace',
                                 stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                 stderr=subprocess.STDOUT, start_new_session=True,
                                 bufsize=0)
            os.set_blocking(p.stdin.fileno(), False)
            j.update(process=p, status='running', output=b'', totalBytes=0, exitCode=None, writes={})
            threading.Thread(target=capture, args=(j,), daemon=True).start()
        else:
            key = req['id']
            if key not in JOBS:
                return {'id': key, 'status': 'lost', 'success': False, 'message': '终端会话不存在，禁止自动重放。'}
            j = JOBS[key]
            if op == 'stop':
                stop(j, 'cancelled')
            elif op == 'input' and j['status'] != 'lost':
                # One pipe write <= PIPE_BUF is atomic/nonblocking: no partial
                # input ambiguity and no duplicate input on workflow retry.
                signature = hashlib.sha256(json.dumps([req['text'], req['close']], ensure_ascii=False).encode()).hexdigest()
                previous = j['writes'].get(req['key'])
                if previous and previous != signature:
                    raise ValueError('input identity reused with different input')
                if not previous:
                    if j['status'] != 'running' or j['process'].stdin.closed:
                        raise ValueError('进程已结束或stdin已关闭')
                    if len(j['writes']) >= 256:
                        raise ValueError('本会话已达到256次输入上限')
                    data = req['text'].encode('utf-8')
                    if data:
                        written = os.write(j['process'].stdin.fileno(), data)
                        if written != len(data):
                            raise RuntimeError('stdin write incomplete; do not replay')
                    j['writes'][req['key']] = signature
                    if req['close']:
                        j['process'].stdin.close()
            elif op not in ('read', 'status', 'input'):
                raise ValueError('unknown terminal operation')
    # Wait only briefly for new output; never hold the broker lock while waiting.
    until = time.monotonic() + req.get('waitMs', 0) / 1000
    cursor = req.get('cursor', 0)
    while time.monotonic() < until:
        with LOCK:
            if j['status'] != 'running' or j['totalBytes'] > cursor:
                break
        time.sleep(0.025)
    with LOCK:
        return view(j, cursor, req.get('maxBytes', 16000))


class Handler(socketserver.StreamRequestHandler):
    def handle(self):
        try:
            raw = self.rfile.readline(1000000)
            result = dispatch(json.loads(raw))
        except Exception as e:
            result = {'success': False, 'error': str(e)}
        self.wfile.write((json.dumps(result, ensure_ascii=False) + '\n').encode())


def server():
    if os.path.exists(JOURNAL):
        with open(JOURNAL) as f:
            JOBS.update(json.load(f))
    if os.path.exists(SOCKET):
        os.unlink(SOCKET)
    threading.Thread(target=monitor, daemon=True).start()
    with socketserver.ThreadingUnixStreamServer(SOCKET, Handler) as srv:
        srv.daemon_threads = True
        os.chmod(SOCKET, 0o600)
        srv.serve_forever()


def connect():
    s = socket.socket(socket.AF_UNIX)
    s.settimeout(10)
    try:
        s.connect(SOCKET)
        return s
    except Exception:
        s.close()
        raise


def client():
    req = json.load(sys.stdin)
    source = req.pop('_source')
    try:
        s = connect()
    except OSError:
        if req['op'] != 'start':
            print(json.dumps({'status': 'lost', 'success': False, 'message': '终端服务不可连接；不会自动重建或重放命令。'}))
            return
        with open(SOCKET + '.lock', 'w') as f:
            fcntl.flock(f, fcntl.LOCK_EX)
            try:
                s = connect()
            except OSError:
                subprocess.Popen([sys.executable, '-u', '-c', source, '--server'],
                                 stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                 stderr=subprocess.DEVNULL, start_new_session=True)
                for _ in range(100):
                    time.sleep(0.025)
                    try:
                        s = connect()
                        break
                    except OSError:
                        pass
                else:
                    raise RuntimeError('terminal broker did not start')
    with s:
        s.sendall((json.dumps(req) + '\n').encode())
        with s.makefile('r') as f:
            result = f.readline(200000)
        if not result:
            raise RuntimeError('terminal reply lost; inspect sessions before retrying')
        print(result.rstrip())


if __name__ == '__main__':
    server() if '--server' in sys.argv else client()
