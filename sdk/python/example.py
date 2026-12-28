"""Run from this folder with a test deployer's AGENTGUARD_API_KEY."""
import os

from agentguard import AgentGuard


def preview_deploy(service, branch):
    return f"Simulation only. Would deploy {service} from {branch}."


if __name__ == "__main__":
    guard = AgentGuard(
        os.getenv("AGENTGUARD_URL", "http://127.0.0.1:3001"),
        os.environ["AGENTGUARD_API_KEY"],
    )
    tools = {"deploy_production": preview_deploy}
    print("Review the request in Approvals within two minutes.")
    try:
        print(guard.run(tools, "deploy_production", {"service": "checkout", "branch": "main"}))
    except (PermissionError, TimeoutError) as error:
        print(error)
