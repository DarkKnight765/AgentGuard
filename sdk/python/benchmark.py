"""Measure sequential local HTTP round trips, including authentication and audit writes."""
import math
import os
from time import perf_counter
from urllib.parse import urlsplit

from agentguard import AgentGuard


if __name__ == "__main__":
    url = os.getenv("AGENTGUARD_URL", "http://127.0.0.1:3001")
    if urlsplit(url).hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise SystemExit("Use a local test server. This creates 105 audit entries.")
    client = AgentGuard(url, os.environ["AGENTGUARD_API_KEY"])
    samples = []
    for i in range(105):
        start = perf_counter()
        result = client.check("read_repository", {})
        elapsed = (perf_counter() - start) * 1000
        if result.get("decision") != "allow":
            raise RuntimeError("Expected an active reader or deployer")
        if i >= 5:
            samples.append(elapsed)

    samples.sort()
    print(f"{len(samples)} successful checks after 5 warm-ups")
    for p in (50, 95, 99):
        print(f"p{p} {samples[math.ceil(len(samples) * p / 100) - 1]:.2f} ms")
