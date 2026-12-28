"""A small synchronous client. The trusted application owns the tool functions."""
import http.client
import json
import time
from urllib.parse import urlsplit


class AgentGuard:
    def __init__(self, base_url, api_key):
        url = urlsplit(base_url)
        local = url.hostname in {"localhost", "127.0.0.1", "::1"}
        if not url.hostname or not (url.scheme == "https" or (local and url.scheme == "http")):
            raise ValueError("Use HTTPS or a local development server")
        if not api_key:
            raise ValueError("Agent key required")
        self._url = url
        self._api_key = api_key

    def _post(self, action, payload):
        # Use a fixed destination. Never forward an agent key through a redirect.
        connection = http.client.HTTPSConnection if self._url.scheme == "https" else http.client.HTTPConnection
        client = connection(self._url.hostname, self._url.port, timeout=10)
        try:
            client.request(
                "POST", f"/api/gateway/{action}", json.dumps(payload, allow_nan=False),
                {"Content-Type": "application/json", "X-API-Key": self._api_key},
            )
            response = client.getresponse()
            if response.status != 200:
                raise RuntimeError(f"AgentGuard returned HTTP {response.status}")
            return json.load(response)
        finally:
            client.close()

    def check(self, tool, args):
        return self._post("check", {"tool": tool, "args": args})

    def claim(self, approval_id, tool, args):
        return self._post("claim", {"approvalId": approval_id, "tool": tool, "args": args})

    def run(self, tools, tool, args, *, timeout=120, poll_interval=2):
        """Only call a registered function with the exact arguments the gateway checked."""
        if timeout <= 0 or poll_interval <= 0:
            raise ValueError("Timeout and polling interval must be positive")
        handler = tools[tool]
        # Freeze a JSON copy before waiting, so the caller cannot change the request.
        snapshot = json.loads(json.dumps(args, allow_nan=False))
        result = self.check(tool, snapshot)
        if result.get("decision") == "needs_approval":
            approval_id = result["approvalId"]
            deadline = time.monotonic() + timeout
            while result.get("decision") == "needs_approval":
                time.sleep(min(poll_interval, max(0, deadline - time.monotonic())))
                if time.monotonic() >= deadline:
                    raise TimeoutError("Approval wait ended")
                result = self.claim(approval_id, tool, snapshot)
                if time.monotonic() >= deadline:
                    raise TimeoutError("Approval wait ended")
        if result.get("decision") != "allow":
            raise PermissionError("AgentGuard blocked this action")
        return handler(**snapshot)
