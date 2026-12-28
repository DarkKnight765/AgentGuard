import unittest
from unittest.mock import Mock

from agentguard import AgentGuard


class ClientTests(unittest.TestCase):
    def setUp(self):
        self.guard = AgentGuard("http://localhost:3001", "test")
        self.handler = Mock(return_value="ran")
        self.tools = {"deploy_production": self.handler}
        self.args = {"service": "checkout", "branch": "main"}

    def run_tool(self, **options):
        return self.guard.run(self.tools, "deploy_production", self.args, poll_interval=0.001, **options)

    def test_only_runs_the_original_request_once(self):
        pending = {"decision": "needs_approval", "approvalId": "ticket"}

        def check(tool, snapshot):
            self.args["service"] = "catalog"
            return pending

        self.guard.check = check
        self.guard.claim = Mock(side_effect=[pending, {"decision": "allow"}])
        self.assertEqual(self.run_tool(), "ran")
        self.handler.assert_called_once_with(service="checkout", branch="main")

    def test_fails_closed(self):
        for result in [{"decision": "deny"}, {}, {"decision": "unknown"}]:
            self.guard.check = Mock(return_value=result)
            with self.assertRaises(PermissionError):
                self.run_tool()
        self.guard.check = Mock(side_effect=OSError("offline"))
        with self.assertRaises(OSError):
            self.run_tool()
        self.handler.assert_not_called()

    def test_pending_request_times_out(self):
        pending = {"decision": "needs_approval", "approvalId": "ticket"}
        self.guard.check = self.guard.claim = Mock(return_value=pending)
        with self.assertRaises(TimeoutError):
            self.run_tool(timeout=0.005)
        self.handler.assert_not_called()

    def test_rejects_remote_plain_http(self):
        with self.assertRaises(ValueError):
            AgentGuard("http://example.test", "test")
