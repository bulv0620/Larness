#!/usr/bin/env python3
"""Built TUI acceptance on disposable Unix PTYs; run after pnpm build."""
import fcntl
import json
import os
from pathlib import Path
import pty
import re
import urllib.request
import select
import shutil
import signal
import socket
import sqlite3
import struct
import subprocess
import tempfile
import termios
import time

ROOT = Path(__file__).resolve().parents[1]
NODE = os.environ.get("LARNESS_TEST_NODE", "node")
# ADR-077 split lifecycle commands: bare `app.js` only prints help. The
# foreground managed TUI now lives in the built tui entry or the source main.
BUILT_TUI = [NODE, str(ROOT / "apps" / "server" / "dist" / "tui.js"), "--managed"]


ANSI_ESCAPE = re.compile(r"\x1b\[[0-?]*[ -/]*[@-~]")


def latest_frame(session):
    return ANSI_ESCAPE.sub("", session.read().split("\x1b[2J")[-1]).replace("\r", "")


def selected_rows(session):
    return [line.rstrip() for line in latest_frame(session).splitlines() if line.startswith("› ")]


def wait_selected(session, expected_prefix, timeout=20):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        session.read()
        rows = selected_rows(session)
        if len(rows) == 1 and rows[0].startswith(f"› {expected_prefix}"):
            return
        if session.proc.poll() is not None:
            raise AssertionError(f"TUI exited {session.proc.returncode} while waiting for selection {expected_prefix!r}")
        time.sleep(0.02)
    raise AssertionError(f"Timed out waiting for selection {expected_prefix!r}; last rows={selected_rows(session)}")


def move_selection(session, key, steps_prefixes):
    for count, prefix in steps_prefixes:
        session.send(key * count)
        wait_selected(session, prefix)


def tap(session, key, expected, timeout=20):
    start = len(session.read())
    session.send(key)
    return session.wait(expected, start, timeout)


def wait_frame(session, text, timeout=20):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        session.read()
        if text in latest_frame(session):
            return
        if session.proc.poll() is not None:
            raise AssertionError(f"TUI exited {session.proc.returncode} while waiting for frame text {text!r}")
        time.sleep(0.02)
    raise AssertionError(f"Timed out waiting for frame text {text!r}")


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def config(directory, port):
    value = {"server": {"host": "127.0.0.1", "port": port}}
    (directory / "config.json").write_text(json.dumps(value))


class Session:
    def __init__(self, directory, port, size=(30, 100), term="xterm-256color", dev=False, command=None):
        self.directory, self.port = directory, port
        self.master, self.slave = pty.openpty()
        self.original = termios.tcgetattr(self.slave)
        self.resize(*size, notify=False)
        env = {k: v for k, v in os.environ.items() if not k.startswith("LARNESS_")}
        env.update(TERM=term, NO_COLOR="1", LARNESS_DATA_DIR=str(directory), LARNESS_PM2_AUTO_INSTALL="0")
        self.cache_directory = tempfile.TemporaryDirectory(prefix="larness-pty-cache-", dir="/tmp") if dev else None
        self.cache_root = Path(self.cache_directory.name) if self.cache_directory else directory / "temporary"
        if dev:
            env["TMPDIR"] = str(self.cache_root)
        if command is not None:
            command = list(command)
        elif dev:
            loader = subprocess.check_output([NODE, "--input-type=module", "-e", "import {createRequire} from 'node:module';console.log(createRequire(process.cwd()+'/apps/server/package.json').resolve('tsx/esm'))"], cwd=ROOT, text=True).strip()
            command = [NODE, "--import", loader, str(ROOT / "apps/server/src/tui/main.ts"), "--managed", "--dev"]
        else:
            command = list(BUILT_TUI)
        self.proc = subprocess.Popen(command, cwd=ROOT, env=env,
                                     stdin=self.slave, stdout=self.slave, stderr=self.slave,
                                     start_new_session=True)
        self.data = b""
        self.children = []

    def resize(self, rows, columns, notify=True):
        fcntl.ioctl(self.slave, termios.TIOCSWINSZ, struct.pack("HHHH", rows, columns, 0, 0))
        if notify:
            os.kill(self.proc.pid, signal.SIGWINCH)

    def read(self, timeout=0.1):
        if select.select([self.master], [], [], timeout)[0]:
            try:
                self.data += os.read(self.master, 65536)
            except OSError:
                pass
        return self.data.decode("utf-8", errors="replace")

    def wait(self, text, after=0, timeout=20):
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            output = self.read()
            if text in output[after:]:
                return output
            if self.proc.poll() is not None:
                raise AssertionError(f"TUI exited {self.proc.returncode} while waiting for {text!r}")
        raise AssertionError(f"Timed out waiting for {text!r}; terminal diagnostic withheld to protect pairing data")

    def send(self, value):
        start = len(self.data.decode("utf-8", errors="replace"))
        os.write(self.master, value)
        return start

    def initialize(self):
        self.wait("修改监听地址或端口？")
        start = self.send(b"n\r")
        self.wait("确认写入配置", start)
        start = self.send(b"y\r")
        self.wait("Larness · 控制面板", start)
        self.children = self.managed_children()

    def managed_children(self):
        rows = subprocess.check_output(["ps", "-axo", "pid=,ppid=,command="], text=True).splitlines()
        return [(int(parts[0]), parts[2]) for row in rows if len(parts := row.strip().split(None, 2)) == 3 and int(parts[1]) == self.proc.pid]

    def record(self, name):
        destination = os.environ.get("LARNESS_TUI_RECORD_DIR")
        if destination:
            # Called only on non-secret overview/log/audit/size frames.
            frame = self.read().split("\x1b[2J")[-1]
            frame = re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]", "", frame).replace("\r", "")
            target = Path(destination)
            target.mkdir(parents=True, exist_ok=True)
            (target / f"{name}.txt").write_text(frame)

    def finish(self, expected=0, screen=True):
        deadline = time.monotonic() + 20
        while self.proc.poll() is None and time.monotonic() < deadline:
            self.read()
        assert self.proc.poll() == expected, f"Unexpected exit: {self.proc.poll()}; terminal output withheld"
        output = self.read()
        if screen:
            assert "\x1b[?1049h" in output and "\x1b[?1049l" in output
        else:
            assert "\x1b[?1049h" not in output
        mask = termios.ECHO | termios.ICANON | termios.ISIG
        assert termios.tcgetattr(self.slave)[3] & mask == self.original[3] & mask, "TTY mode was not restored"
        assert not (self.directory / "larness.lock").exists()
        assert not (self.directory / "ipc/token").exists()
        with socket.socket() as sock:
            assert sock.connect_ex(("127.0.0.1", self.port)) != 0, "Server still listening"
        assert not list(self.cache_root.glob("larness-vite-cache-*")), "Managed Vite cache remains after shutdown"
        for pid, _command in self.children:
            try:
                os.kill(pid, 0)
            except ProcessLookupError:
                continue
            raise AssertionError("Managed child still alive after TUI exit")

    def close(self):
        if self.proc.poll() is None:
            os.killpg(self.proc.pid, signal.SIGTERM)
            try:
                self.proc.wait(timeout=20)
            except subprocess.TimeoutExpired:
                os.killpg(self.proc.pid, signal.SIGKILL)
                self.proc.wait()
        os.close(self.master)
        os.close(self.slave)
        if self.cache_directory:
            self.cache_directory.cleanup()


def main():
    with tempfile.TemporaryDirectory(prefix="larness-tui-pty-") as temp:
        root = Path(temp)
        non_tty = root / "non-tty"
        env = {**os.environ, "LARNESS_DATA_DIR": str(non_tty), "TERM": "xterm", "LARNESS_PM2_AUTO_INSTALL": "0"}
        result = subprocess.run(BUILT_TUI, cwd=ROOT, env=env, capture_output=True, timeout=10)
        assert result.returncode != 0 and b"TTY" in result.stderr
        assert not non_tty.exists(), "Non-TTY invocation started the server"
        print("PASS non-TTY rejected before child startup")

        dumb = root / "dumb"
        session = Session(dumb, free_port(), term="dumb")
        try:
            session.finish(expected=1, screen=False)
            assert not dumb.exists(), "TERM=dumb invocation started the server"
            print("PASS TERM=dumb rejected on a real TTY before child startup")
        finally:
            session.close()

        for mode in ["normal", "dev-normal", "dev-web-failure", "dev-web-killed", "dev-sigterm", "pairing", "reading", "management", "long-lists", "counts", "server-exit", "ctrl-c", "sigterm", "sighup", "startup-sigterm", "startup-failure"]:
            directory = root / mode
            directory.mkdir()
            port = free_port()
            config(directory, port)
            blocker = None
            if mode in ["startup-failure", "startup-sigterm"]:
                blocker = socket.socket()
                blocker.bind(("127.0.0.1", port))
                blocker.listen()
            session = Session(directory, port, dev=mode.startswith("dev-"))
            try:
                if mode == "startup-sigterm":
                    session.wait("启动")
                    os.kill(session.proc.pid, signal.SIGTERM)
                    blocker.close()
                    blocker = None
                    session.finish()
                elif mode == "startup-failure":
                    # Close the blocker before checking that our child is gone.
                    end = time.monotonic() + 15
                    while session.proc.poll() is None and time.monotonic() < end:
                        session.read()
                    blocker.close()
                    blocker = None
                    session.finish(expected=1)
                else:
                    session.initialize()
                    if mode == "pairing":
                        def post(route, value, extra_headers=None):
                            headers = {"Content-Type": "application/json", "Origin": f"http://localhost:{port}"}
                            if extra_headers:
                                headers.update(extra_headers)
                            request = urllib.request.Request(f"http://localhost:{port}{route}", data=json.dumps(value).encode(), headers=headers)
                            with urllib.request.urlopen(request, timeout=5) as response:
                                return json.load(response)
                        application = post("/api/pairing/requests", {"clientLabel": "PTY test browser"})
                        start = session.send(b"p")
                        session.wait("PTY test browser", start)
                        start = session.send(b"\r")
                        session.wait("配对操作", start)
                        start = session.send(b"\r")
                        session.wait("批准确认", start)
                        start = session.send(b"\r")
                        session.wait("配对操作", start)
                        start = session.send(b"\r")
                        session.wait("批准确认", start)
                        start = session.send(b"\x1b[B\r\r")
                        output = session.wait("仅显示本次", start)
                        match = re.search(r"    ([A-Z0-9]{5}-[A-Z0-9]{5})", output[start:])
                        assert match is not None, "Pairing code was not in the dedicated page"
                        test_code = match.group(1)
                        # Temporary isolated instance only; never print the test code/token.
                        post(
                            "/api/pairing/redeem",
                            {"requestId": application["requestId"], "code": test_code},
                            {"x-pairing-token": application["pollToken"]},
                        )
                        start = session.send(b"\x1b")
                        output = session.wait("待审批配对", start)
                        assert test_code not in output[start:], "Code leaked onto the list page"
                        start = session.send(b"\x1b")
                        session.wait("Larness · 控制面板", start)
                        start = session.send(b"q")
                        session.wait("退出确认", start)
                        session.send(b"\x1b[B\r")
                    elif mode == "reading":
                        overview = session.wait("访问域名：未登记", 0)
                        assert "监听：" in overview and "浏览器：" in overview, "Overview address lines missing"
                        session.record("overview-100x30")
                        log = directory / "logs/larness.log"
                        with log.open("a") as stream:
                            stream.write("\n".join(f"PTY-log-{i:03d} 中文长日志 " + "可阅读😀" * 20 for i in range(220)) + "\n")
                        start = session.send(b"l")
                        session.wait("PTY-log-219", start)
                        session.record("logs-100x30")
                        start = session.send(b"\x1b[H")
                        session.wait("PTY-log-020", start)
                        with log.open("a") as stream:
                            stream.write("PTY-new-after-snapshot\n")
                        start = session.send(b"\x1b[C")
                        session.wait("日志 · 子进程", start)
                        start = session.send(b"\x1b[D")
                        output = session.wait("PTY-log-020", start)
                        assert "PTY-new-after-snapshot" not in output[start:]
                        start = session.send(b"\x1b[F")
                        session.wait("PTY-log-219", start)
                        start = session.send(b"r")
                        session.wait("PTY-new-after-snapshot", start)
                        start = session.send(b"\x1b")
                        output = session.wait("Larness · 控制面板", start)
                        assert "PTY-log-" not in output[start:]
                        start = session.send(b"a")
                        session.wait("auth.init", start)
                        session.record("audit-100x30")
                        start = len(session.read())
                        session.resize(24, 80)
                        session.wait("Larness · 审计", start)
                        session.record("audit-80x24")
                        start = len(session.read())
                        session.resize(16, 60)
                        session.wait("终端空间不足", start)
                        session.record("small-60x16")
                        start = session.send(b"\x1b")
                        session.wait("终端空间不足", start)
                        start = len(session.read())
                        session.resize(24, 80)
                        session.wait("Larness · 控制面板", start)
                        session.record("overview-80x24")
                        start = session.send(b"l")
                        session.wait("PTY-new-after-snapshot", start)
                        session.record("logs-80x24")
                        session.send(b"\x03")
                    elif mode == "management":
                        now_ms = int(time.time() * 1000)
                        conn = sqlite3.connect(directory / "larness.db", timeout=5)
                        conn.execute("PRAGMA busy_timeout = 5000")
                        conn.execute(
                            "INSERT INTO browser_sessions (id, device_id, token_hash, kind, origin, ip, user_agent, created_at, last_seen_at, expires_at, revoked_at) VALUES (?, ?, ?, 'passkey', ?, ?, ?, ?, ?, ?, NULL)",
                            ("bs_aaaa1111-1111-1111-1111-111111111111", "dev_aaaa1111-1111-1111-1111-111111111111", "hash-pty-a", "https://a.example.test", "198.51.100.1", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36", now_ms, now_ms, now_ms + 3600000),
                        )
                        conn.execute(
                            "INSERT INTO trusted_devices (id, label, created_at, last_seen_at, revoked_at) VALUES (?, ?, ?, NULL, NULL)",
                            ("dev_aaaa1111-1111-1111-1111-111111111111", "MacBook", now_ms - 1000),
                        )
                        conn.execute(
                            "INSERT INTO webauthn_credentials (id, device_id, credential_id, public_key, rp_id, counter, transports_json, backup_eligible, backup_state, created_at, last_used_at, revoked_at) VALUES (?, ?, ?, ?, ?, 0, '[]', 1, 0, ?, NULL, NULL)",
                            ("cred_aaaa1111-1111-1111-1111-111111111111", "dev_aaaa1111-1111-1111-1111-111111111111", "raw-pty-a", "key-a", "a.example.test", now_ms - 1000),
                        )
                        conn.execute(
                            "INSERT INTO trusted_devices (id, label, created_at, last_seen_at, revoked_at) VALUES (?, ?, ?, NULL, NULL)",
                            ("dev_bbbb2222-2222-2222-2222-222222222222", "MacBook", now_ms - 2000),
                        )
                        conn.execute(
                            "INSERT INTO webauthn_credentials (id, device_id, credential_id, public_key, rp_id, counter, transports_json, backup_eligible, backup_state, created_at, last_used_at, revoked_at) VALUES (?, ?, ?, ?, ?, 0, '[]', 1, 1, ?, NULL, NULL)",
                            ("cred_aaaa2222-2222-2222-2222-222222222222", "dev_bbbb2222-2222-2222-2222-222222222222", "raw-pty-b", "key-b", "a.example.test", now_ms - 2000),
                        )
                        conn.execute(
                            "INSERT INTO browser_sessions (id, device_id, token_hash, kind, origin, ip, user_agent, created_at, last_seen_at, expires_at, revoked_at) VALUES (?, ?, ?, 'passkey', ?, ?, ?, ?, ?, ?, NULL)",
                            ("bs_bbbb2222-2222-2222-2222-222222222222", "dev_bbbb2222-2222-2222-2222-222222222222", "hash-pty-b", "https://a.example.test", "198.51.100.2", "Mozilla/5.0 (X11; Linux x86_64; rv:142.0) Gecko/20100101 Firefox/142.0", now_ms, now_ms, now_ms + 3600000),
                        )
                        conn.commit()
                        conn.close()
                        start = len(session.read())
                        session.send(b"d")
                        session.wait("Larness · Passkey 管理", start)
                        session.wait("cred_aaaa1", start)
                        session.wait("cred_aaaa2", start)
                        start = len(session.read())
                        session.send(b"\r")
                        session.wait("Passkey 详情", start)
                        session.wait("有效登录会话数：1", start)
                        session.record("passkeys-detail-100x30")
                        start = len(session.read())
                        session.send(b"\r")
                        session.wait("撤销 Passkey 确认", start)
                        session.wait("受影响有效会话：1", start)
                        session.wait("› 取消", start)
                        session.record("passkeys-confirm-100x30")
                        start = len(session.read())
                        session.send(b"\r")
                        session.wait("Passkey 详情", start)
                        start = len(session.read())
                        session.send(b"\r")
                        session.wait("撤销 Passkey 确认", start)
                        start = len(session.read())
                        session.send(b"\x1b[B\r")
                        session.wait("已撤销 Passkey cred_aaaa1", start)
                        session.wait("状态：已撤销", start)
                        session.record("passkeys-revoked-100x30")
                        start = len(session.read())
                        session.send(b"\x1b")
                        session.wait("Larness · Passkey 管理", start)
                        session.wait("cred_aaaa2", start)
                        output = session.read()
                        assert "cred_aaaa2" in output, "other passkey disappeared after revoking one credential"
                        start = len(session.read())
                        session.send(b"\x1b")
                        session.wait("Larness · 控制面板", start)
                        start = len(session.read())
                        session.send(b"s")
                        session.wait("Larness · 登录会话管理", start)
                        session.wait("bs_bbbb2", start)
                        session.wait("cred_aaaa2", start)
                        session.wait("Firefox 142 / Linux", start)
                        session.record("sessions-list-100x30")
                        start = len(session.read())
                        session.send(b"\r")
                        session.wait("登录会话详情", start)
                        session.wait("仅踢出所选浏览器会话", start)
                        session.record("sessions-detail-100x30")
                        start = len(session.read())
                        session.send(b"\r")
                        session.wait("踢出会话确认", start)
                        session.wait("› 取消", start)
                        session.record("sessions-confirm-100x30")
                        start = len(session.read())
                        session.send(b"\r")
                        session.wait("登录会话详情", start)
                        start = len(session.read())
                        session.send(b"\r")
                        session.wait("踢出会话确认", start)
                        start = len(session.read())
                        session.send(b"\x1b[B\r")
                        session.wait("已踢出会话 bs_bbbb2", start)
                        session.wait("暂无有效登录会话", start)
                        session.record("sessions-empty-100x30")
                        start = len(session.read())
                        session.send(b"\x1b")
                        session.wait("Larness · 控制面板", start)
                        start = len(session.read())
                        session.send(b"q")
                        session.wait("退出确认", start)
                        session.send(b"\x1b[B\r")
                    elif mode == "long-lists":
                        now_ms = int(time.time() * 1000)
                        conn = sqlite3.connect(directory / "larness.db", timeout=5)
                        conn.execute("PRAGMA busy_timeout = 5000")
                        for number in range(1, 31):
                            code = f"{number:02d}"
                            device = f"dev_p{code}"
                            credential = f"cred_p{code}"
                            session_id = f"bs_p{code}"
                            domain = f"w{code}.example.test"
                            conn.execute(
                                "INSERT INTO trusted_devices (id, label, created_at, last_seen_at, revoked_at) VALUES (?, ?, ?, NULL, NULL)",
                                (device, "Scroll", now_ms - 1000),
                            )
                            conn.execute(
                                "INSERT INTO webauthn_credentials (id, device_id, credential_id, public_key, rp_id, counter, transports_json, backup_eligible, backup_state, created_at, last_used_at, revoked_at) VALUES (?, ?, ?, ?, ?, 0, '[]', 1, 0, ?, NULL, NULL)",
                                (credential, device, f"raw-scroll-{code}", f"key-{code}", domain, now_ms - 1000),
                            )
                            conn.execute(
                                "INSERT INTO browser_sessions (id, device_id, token_hash, kind, origin, ip, user_agent, created_at, last_seen_at, expires_at, revoked_at) VALUES (?, ?, ?, 'passkey', ?, ?, ?, ?, ?, ?, NULL)",
                                (session_id, device, f"hash-scroll-{code}", f"https://{domain}", "198.51.100.10", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36", now_ms, now_ms, now_ms + 3600000),
                            )
                            conn.execute(
                                "INSERT INTO access_origins (origin, enabled, revision, created_at, updated_at) VALUES (?, 1, 1, ?, ?)",
                                (f"https://{domain}", now_ms, now_ms),
                            )
                        conn.commit()
                        conn.close()

                        start = len(session.read())
                        session.send(b"d")
                        session.wait("Larness · Passkey 管理", start)
                        wait_selected(session, "cred_p01")
                        move_selection(
                            session,
                            b"\x1b[B",
                            [(10, "cred_p11"), (10, "cred_p21"), (9, "cred_p30")],
                        )
                        session.record("scroll-passkeys-100x30")
                        tap(session, b"\r", "Passkey 详情")
                        session.wait("凭据标识：cred_p30")
                        session.wait("域名：w30.example.test")
                        tap(session, b"\x1b", "Larness · Passkey 管理")
                        wait_selected(session, "cred_p30")
                        start = len(session.read())
                        session.resize(24, 80)
                        session.wait("Larness · Passkey 管理", start)
                        wait_selected(session, "cred_p30")
                        move_selection(
                            session,
                            b"\x1b[A",
                            [(10, "cred_p20"), (10, "cred_p10"), (9, "cred_p01")],
                        )
                        move_selection(session, b"\x1b[B", [(10, "cred_p11"), (10, "cred_p21")])
                        session.record("scroll-passkeys-80x24")
                        tap(session, b"\r", "Passkey 详情")
                        session.wait("凭据标识：cred_p21")
                        session.wait("域名：w21.example.test")
                        tap(session, b"\r", "撤销 Passkey 确认")
                        wait_selected(session, "取消")
                        assert "› 确认撤销" not in latest_frame(session)
                        tap(session, b"\x1b", "Passkey 详情")
                        tap(session, b"\x1b", "Larness · Passkey 管理")
                        tap(session, b"\x1b", "Larness · 控制面板")

                        tap(session, b"s", "Larness · 登录会话管理")
                        wait_selected(session, "bs_p01")
                        move_selection(session, b"\x1b[B", [(10, "bs_p11"), (10, "bs_p21")])
                        session.record("scroll-sessions-80x24")
                        tap(session, b"\r", "登录会话详情")
                        session.wait("会话标识：bs_p21")
                        session.wait("访问来源：https://w21.example.test")
                        tap(session, b"\x1b", "Larness · 登录会话管理")
                        wait_selected(session, "bs_p21")
                        start = len(session.read())
                        session.resize(30, 100)
                        session.wait("Larness · 登录会话管理", start)
                        wait_selected(session, "bs_p21")
                        move_selection(session, b"\x1b[B", [(9, "bs_p30")])
                        session.record("scroll-sessions-100x30")
                        tap(session, b"\r", "登录会话详情")
                        session.wait("会话标识：bs_p30")
                        tap(session, b"\x1b", "Larness · 登录会话管理")
                        tap(session, b"\x1b", "Larness · 控制面板")

                        tap(session, b"m", "Larness · 访问域名")
                        wait_selected(session, "https://w01.example.test")
                        move_selection(
                            session,
                            b"\x1b[B",
                            [(10, "https://w11.example.test"), (10, "https://w21.example.test")],
                        )
                        session.record("scroll-domains-100x30")
                        start = len(session.read())
                        session.resize(24, 80)
                        session.wait("Larness · 访问域名", start)
                        wait_selected(session, "https://w21.example.test")
                        session.record("scroll-domains-80x24")
                        move_selection(session, b"\x1b[B", [(9, "https://w30.example.test")])
                        tap(session, b"\r", "域名详情")
                        session.wait("域名：https://w30.example.test")
                        tap(session, b"\r", "停用域名确认")
                        wait_selected(session, "取消")
                        tap(session, b"\x1b", "域名详情")
                        tap(session, b"\x1b", "Larness · 访问域名")
                        tap(session, b"\x1b", "Larness · 控制面板")
                        tap(session, b"q", "退出确认")
                        session.send(b"\x1b[B\r")
                    elif mode == "counts":
                        now_ms = int(time.time() * 1000)
                        origin = f"http://localhost:{port}"
                        conn = sqlite3.connect(directory / "larness.db", timeout=5)
                        conn.execute("PRAGMA busy_timeout = 5000")
                        conn.execute(
                            "INSERT INTO trusted_devices (id, label, created_at, last_seen_at, revoked_at) VALUES (?, ?, ?, NULL, NULL)",
                            ("dev_count_a", "Count A", now_ms - 1000),
                        )
                        conn.execute(
                            "INSERT INTO trusted_devices (id, label, created_at, last_seen_at, revoked_at) VALUES (?, ?, ?, NULL, NULL)",
                            ("dev_count_b", "Count B", now_ms - 2000),
                        )
                        conn.execute(
                            "INSERT INTO webauthn_credentials (id, device_id, credential_id, public_key, rp_id, counter, transports_json, backup_eligible, backup_state, created_at, last_used_at, revoked_at) VALUES (?, ?, ?, ?, 'localhost', 0, '[]', 1, 0, ?, NULL, NULL)",
                            ("cred_aaaa1", "dev_count_a", "raw-count-a", "key-count-a", now_ms - 1000),
                        )
                        conn.execute(
                            "INSERT INTO webauthn_credentials (id, device_id, credential_id, public_key, rp_id, counter, transports_json, backup_eligible, backup_state, created_at, last_used_at, revoked_at) VALUES (?, ?, ?, ?, 'localhost', 0, '[]', 1, 0, ?, NULL, NULL)",
                            ("cred_aaaa2", "dev_count_b", "raw-count-b", "key-count-b", now_ms - 2000),
                        )
                        sessions_rows = [
                            ("bs_count1", "dev_count_a", "hash-count-active", now_ms, now_ms, now_ms + 3600000, None),
                            ("bs_count_idle", "dev_count_a", "hash-count-idle", now_ms - 31 * 60000, now_ms - 31 * 60000, now_ms + 3600000, None),
                            ("bs_count_expired", "dev_count_a", "hash-count-expired", now_ms, now_ms, now_ms - 1000, None),
                        ]
                        for session_id, device_id, token_hash, created_at, last_seen_at, expires_at, revoked_at in sessions_rows:
                            conn.execute(
                                "INSERT INTO browser_sessions (id, device_id, token_hash, kind, origin, ip, user_agent, created_at, last_seen_at, expires_at, revoked_at) VALUES (?, ?, ?, 'passkey', ?, ?, ?, ?, ?, ?, ?)",
                                (session_id, device_id, token_hash, origin, "198.51.100.20", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36", created_at, last_seen_at, expires_at, revoked_at),
                            )
                        conn.commit()
                        conn.close()

                        tap(session, b"s", "Larness · 登录会话管理")
                        wait_selected(session, "bs_count")
                        wait_frame(session, "1 项")
                        wait_frame(session, "cred_aaaa1")
                        assert "cred_aaaa2" not in latest_frame(session), "inactive credential appeared in active session list"
                        assert "· cred_aaa\n" not in latest_frame(session), "active session list re-shortened the credential marker"
                        session.record("counts-sessions-100x30")
                        tap(session, b"\x1b", "Larness · 控制面板")

                        tap(session, b"d", "Larness · Passkey 管理")
                        wait_selected(session, "cred_aaaa1")
                        wait_frame(session, "会话 1")
                        wait_frame(session, "会话 0")
                        wait_frame(session, "cred_aaaa2")
                        session.record("counts-passkeys-100x30")
                        tap(session, b"\r", "Passkey 详情")
                        wait_frame(session, "凭据标识：cred_aaaa1")
                        wait_frame(session, "有效登录会话数：1")
                        session.record("counts-passkey-detail-100x30")
                        tap(session, b"\r", "撤销 Passkey 确认")
                        wait_selected(session, "取消")
                        assert "› 确认撤销" not in latest_frame(session)
                        tap(session, b"\r", "Passkey 详情")
                        tap(session, b"\r", "撤销 Passkey 确认")
                        tap(session, b"\x1b[B\r", "已撤销 Passkey cred_aaaa1：结束 1 个会话")
                        wait_frame(session, "状态：已撤销")
                        session.record("counts-passkey-revoked-100x30")

                        conn = sqlite3.connect(directory / "larness.db", timeout=5)
                        conn.execute("PRAGMA busy_timeout = 5000")
                        rows = dict(conn.execute("SELECT id, revoked_at FROM browser_sessions WHERE device_id = 'dev_count_a'").fetchall())
                        conn.close()
                        assert len(rows) == 3 and all(value is not None for value in rows.values()), "historical device sessions were not invalidated"

                        tap(session, b"\x1b", "Larness · Passkey 管理")
                        wait_frame(session, "cred_aaaa2")
                        tap(session, b"\x1b", "Larness · 控制面板")
                        tap(session, b"s", "Larness · 登录会话管理")
                        wait_frame(session, "暂无有效登录会话")
                        session.record("counts-sessions-empty-100x30")
                        tap(session, b"\x1b", "Larness · 控制面板")
                        tap(session, b"q", "退出确认")
                        session.send(b"\x1b[B\r")
                    elif mode == "server-exit":
                        # The managed TUI owns the server. An external SIGTERM
                        # must drain cleanly and release the instance lock
                        # instead of being killed again by the supervisor.
                        record = json.loads((directory / "larness.lock").read_text())
                        start = len(session.read())
                        os.kill(record["pid"], signal.SIGTERM)
                        session.wait("服务已停止", start, timeout=30)
                    elif mode in ["dev-web-failure", "dev-web-killed"]:
                        wrappers = [pid for pid, command in session.children if "managed-vite.ts" in command]
                        assert len(wrappers) == 1
                        os.kill(wrappers[0], signal.SIGKILL if mode == "dev-web-killed" else signal.SIGTERM)
                    elif mode in ["normal", "dev-normal"]:
                        start = session.send(b"q")
                        session.wait("退出确认", start)
                        start = session.send(b"\r")
                        session.wait("Larness · 控制面板", start)
                        start = len(session.read())
                        session.resize(16, 60)
                        session.wait("终端空间不足", start)
                        start = len(session.read())
                        session.resize(24, 80)
                        session.wait("Larness · 控制面板", start)
                        start = session.send(b"q")
                        session.wait("退出确认", start)
                        session.send(b"\x1b[B\r")
                    elif mode == "ctrl-c":
                        session.send(b"\x03")
                    else:
                        os.kill(session.proc.pid, signal.SIGHUP if mode == "sighup" else signal.SIGTERM)
                    session.finish(expected=1 if mode in ["dev-web-failure", "dev-web-killed"] else 0)
                print(f"PASS {mode}: real TTY mode/screen restored; children, lock and IPC released")
            finally:
                if blocker is not None:
                    blocker.close()
                session.close()


        # Attached TUI mode against an independent background server.
        attached_dir = root / "attached"
        attached_dir.mkdir()
        shutil.copy2(root / "normal" / "larness.db", attached_dir / "larness.db")
        port = free_port()
        config(attached_dir, port)
        now_ms = int(time.time() * 1000)
        conn = sqlite3.connect(attached_dir / "larness.db", timeout=5)
        conn.execute(
            "INSERT INTO trusted_devices (id, label, created_at, last_seen_at, revoked_at) VALUES (?, ?, ?, NULL, NULL)",
            ("dev_attach1", "Attached MacBook", now_ms - 1000),
        )
        conn.execute(
            "INSERT INTO webauthn_credentials (id, device_id, credential_id, public_key, rp_id, counter, transports_json, backup_eligible, backup_state, created_at, last_used_at, revoked_at) VALUES (?, ?, ?, ?, ?, 0, '[]', 1, 0, ?, NULL, NULL)",
            ("cred_attach1", "dev_attach1", "raw-attach", "key-attach", "attached.example.test", now_ms - 1000),
        )
        conn.execute(
            "INSERT INTO browser_sessions (id, device_id, token_hash, kind, origin, ip, user_agent, created_at, last_seen_at, expires_at, revoked_at) VALUES (?, ?, ?, 'passkey', ?, ?, ?, ?, ?, ?, NULL)",
            ("bs_attach1", "dev_attach1", "hash-attach", "https://attached.example.test", "198.51.100.9", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36", now_ms, now_ms, now_ms + 3600000),
        )
        conn.commit()
        conn.close()
        server_env = {k: v for k, v in os.environ.items() if not k.startswith("LARNESS_")}
        server_env.update(LARNESS_DATA_DIR=str(attached_dir), LARNESS_PM2_AUTO_INSTALL="0", LARNESS_LOG_LEVEL="warn")
        server = subprocess.Popen(
            [NODE, str(ROOT / "apps/server/dist/index.js")],
            cwd=ROOT,
            env=server_env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
        session = None
        try:
            deadline = time.monotonic() + 20
            while time.monotonic() < deadline:
                if server.poll() is not None:
                    raise AssertionError("background server exited during attached mode setup")
                try:
                    with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=1) as response:
                        if response.status == 200:
                            break
                except Exception:
                    time.sleep(0.1)
            else:
                raise AssertionError("background server did not become healthy")
            session = Session(
                attached_dir,
                port,
                command=[NODE, str(ROOT / "apps/server/dist/tui.js"), "--attach"],
            )
            session.wait("Larness · 控制面板")
            overview = session.read()
            for label in ("注册申请", "Passkey 管理", "登录会话管理", "访问域名", "停止服务", "退出面板"):
                assert label in overview, f"attached overview missing {label}"
            assert "p/d/s/m/l/a" in overview, "attached overview shortcuts missing"
            session.record("attached-overview-100x30")
            start = len(session.read())
            session.send(b"d")
            session.wait("Larness · Passkey 管理", start)
            session.wait("cred_att", start)
            session.record("attached-passkeys-100x30")
            start = len(session.read())
            session.send(b"\r")
            session.wait("Passkey 详情", start)
            session.record("attached-passkey-detail-100x30")
            session.wait("attached.example.test", start)
            start = len(session.read())
            session.send(b"\x1b")
            session.wait("Larness · Passkey 管理", start)
            start = len(session.read())
            session.send(b"\x1b")
            session.wait("Larness · 控制面板", start)
            start = len(session.read())
            session.send(b"s")
            session.wait("Larness · 登录会话管理", start)
            session.wait("bs_attac", start)
            session.wait("Chrome 141 / macOS", start)
            session.record("attached-sessions-100x30")
            start = len(session.read())
            session.send(b"\x1b")
            session.wait("Larness · 控制面板", start)
            start = len(session.read())
            session.send(b"q")
            session.wait("退出确认", start)
            session.wait("退出面板不会停止服务", start)
            session.record("attached-exit-100x30")
            start = len(session.read())
            session.send(b"\x1b[B\r")
            end = time.monotonic() + 10
            while session.proc.poll() is None and time.monotonic() < end:
                session.read()
            assert session.proc.poll() == 0, f"attached TUI exited {session.proc.poll()}"
            output = session.read()
            assert "\x1b[?1049h" in output and "\x1b[?1049l" in output
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=2) as response:
                assert response.status == 200, "exiting attached panel stopped the server"
            assert (attached_dir / "larness.lock").exists(), "exit panel stopped the server lock"
            os.killpg(server.pid, signal.SIGTERM)
            server.wait(timeout=20)
            deadline = time.monotonic() + 10
            while time.monotonic() < deadline and (attached_dir / "larness.lock").exists():
                time.sleep(0.1)
            assert not (attached_dir / "larness.lock").exists(), "attached server lock was not released"
            assert not (attached_dir / "ipc/token").exists(), "attached server ipc token remained"
            print("PASS attached: real TUI attaches to background server, pages and exit-panel semantics verified")
        finally:
            if session is not None:
                session.close()
            if server.poll() is None:
                os.killpg(server.pid, signal.SIGTERM)
                try:
                    server.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    os.killpg(server.pid, signal.SIGKILL)
                    server.wait()

if __name__ == "__main__":
    main()
