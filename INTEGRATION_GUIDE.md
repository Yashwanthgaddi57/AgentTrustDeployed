# Integration guide

## Python SDK

```bash
pip install -e packages/python-sdk
```

```python
from agenttrust_sdk import AgentTrust

client = AgentTrust(gateway_url="https://gateway.example", api_key="<agent-credential>")
result = client.execute("read_incident", {"id": "INC001"})
print(result.decision, result.execution_status)
```

Bearer authentication remains unchanged; do not use dashboard cookies for
machine clients.

## LangGraph / LangChain adapter

Install optional dependencies:

```bash
pip install -e "packages/python-sdk[langgraph]"
# or: pip install langchain-core langgraph
```

```python
from agenttrust_sdk import AgentTrust
from agenttrust_sdk.adapters.langgraph import as_langgraph_tools

tools = as_langgraph_tools(AgentTrust(gateway_url=..., api_key=...))
```

The adapter converts each gateway tool's `input_schema` (including nested MCP
schemas) into a Pydantic `args_schema`. This preserves required fields,
types, defaults and nested objects. Arguments are validated before the gateway
call; denied or approval-required decisions are returned as the tool result
rather than executed.

Tested locally against `langchain-core 1.9.5` and `langgraph 1.3.3`.

## OpenAI adapter and generic toolkit

Existing modules:
`agenttrust_sdk.adapters.openai.openai_tool_definitions`,
`execute_openai_tool_call`, and `agenttrust_sdk.adapters.generic.AgentTrustToolkit`.

## REST

Send `POST {gateway}/api/v1/gateway/execute` with a Bearer agent token and JSON
`{"tool": "...", "arguments": {...}}`. Add `Idempotency-Key` for safe retries.

## MCP

Register a `STREAMABLE_HTTP` MCP server in the dashboard or via
`/api/v1/mcp-servers`, test/discover tools, then enable selected tools. Tools
are only callable through the gateway after policy evaluation. The public test
server used in earlier testing was `https://learn.microsoft.com/api/mcp`; it was
not called again in this pass.

## Not available in this release

ServiceNow, Jira, GitHub, Slack, Teams, SharePoint, AWS, PostgreSQL, Splunk and
Dynatrace connectors, the integration marketplace, and Quick Connect code
generation are not implemented. Do not advertise them as operational.
