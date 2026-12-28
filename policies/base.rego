package agentguard

default allow = false
default needs_approval = false

# A tool must be explicitly listed. A name starting with "read" is not enough.
allow if {
  input.role in {"reader", "deployer"}
  input.tool in {
    "read_repository", "read_logs", "read_config", "get_file",
    "get_metrics", "get_issues", "get_status", "get_config",
  }
}

# Only these two fields are reviewed. Reject hidden options such as force.
needs_approval if {
  input.role == "deployer"
  input.tool == "deploy_production"
  input.args.branch == "main"
  input.args.service in {"checkout", "catalog"}
  count(input.args) == 2
}

needs_approval if {
  input.role in {"reader", "deployer"}
  input.tool == "delete_repository"
  input.args.repository == "sandbox"
  count(input.args) == 1
}
