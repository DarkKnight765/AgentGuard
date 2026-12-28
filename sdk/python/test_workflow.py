"""End-to-end test against the disposable local server used by CI."""
import json
import os
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from agentguard import AgentGuard

URL = os.getenv("AGENTGUARD_TEST_URL")
TOOL = "deploy_production"
ARGS = {"service": "checkout", "branch": "main"}


def admin(path, data=None, method=None):
    headers = {
        "Authorization": "Bearer " + os.environ["AGENTGUARD_TEST_ADMIN"],
        "Content-Type": "application/json",
    }
    body = None if data is None else json.dumps(data).encode()
    request = Request(URL + "/api/" + path, body, headers, method=method)
    with urlopen(request, timeout=5) as response:
        return json.load(response)


@unittest.skipUnless(URL, "Requires a disposable local AgentGuard server")
class Workflow(unittest.TestCase):
    def setUp(self):
        self.assertIn(urlsplit(URL).hostname, {"localhost", "127.0.0.1"})
        agent = admin("agents", {"name": "Test", "owner": "CI", "role": "deployer"})
        self.agent_id = agent["id"]
        self.client = AgentGuard(URL, agent["apiKey"])

    def decide(self, approval_id, decision):
        admin(f"approvals/{approval_id}/decide", {"decision": decision})

    def test_agent_waits_for_a_reviewer(self):
        actions = []
        tools = {TOOL: lambda **args: actions.append(args)}
        with ThreadPoolExecutor() as pool:
            job = pool.submit(self.client.run, tools, TOOL, ARGS, timeout=8, poll_interval=0.05)
            for _ in range(50):
                pending = admin("approvals?status=pending")
                ticket = next((a for a in pending if a["auditLog"]["agentId"] == self.agent_id), None)
                if ticket:
                    break
                time.sleep(0.05)
            self.assertIsNotNone(ticket)
            self.assertNotIn("requestHash", ticket)
            self.assertEqual(actions, [])
            self.decide(ticket["id"], "approve")
            job.result(timeout=5)
            self.assertEqual(actions, [ARGS])

    def test_only_one_matching_agent_can_claim_once(self):
        ticket = self.client.check(TOOL, ARGS)["approvalId"]
        self.assertEqual(self.client.claim(ticket, TOOL, ARGS)["decision"], "needs_approval")
        self.decide(ticket, "approve")
        other = admin("agents", {"name": "Other", "owner": "CI", "role": "deployer"})
        stranger = AgentGuard(URL, other["apiKey"])
        self.assertEqual(stranger.claim(ticket, TOOL, ARGS)["decision"], "deny")
        changed = {**ARGS, "service": "catalog"}
        self.assertEqual(self.client.claim(ticket, TOOL, changed)["decision"], "deny")
        self.assertEqual(self.client.claim(ticket, "delete_repository", {"repository": "sandbox"})["decision"], "deny")
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda _: self.client.claim(ticket, TOOL, ARGS)["decision"], range(4)))
        self.assertCountEqual(results, ["allow", "deny", "deny", "deny"])
        self.assertEqual(self.client.claim(ticket, TOOL, ARGS)["decision"], "deny")

    def test_denial_role_change_and_suspension(self):
        ticket = self.client.check(TOOL, ARGS)["approvalId"]
        self.decide(ticket, "deny")
        self.assertEqual(self.client.claim(ticket, TOOL, ARGS)["decision"], "deny")
        ticket = self.client.check(TOOL, ARGS)["approvalId"]
        self.decide(ticket, "approve")
        admin("agents/" + self.agent_id, {"role": "reader"}, "PATCH")
        self.assertEqual(self.client.claim(ticket, TOOL, ARGS)["decision"], "deny")
        admin("agents/" + self.agent_id, {"role": "deployer", "status": "suspended"}, "PATCH")
        self.assertEqual(self.client.claim(ticket, TOOL, ARGS)["decision"], "deny")

    def test_audit_hides_unexpected_values(self):
        args = {"branch": "main", "headers": {"token": "sensitive"}, "password": "hidden"}
        self.assertEqual(self.client.check("read_repository", args)["decision"], "allow")
        result = admin("audit?agentId=" + self.agent_id)
        preview = json.loads(result["data"][0]["argsSummary"])
        self.assertEqual(preview, {"branch": "main", "other": "[redacted]"})
