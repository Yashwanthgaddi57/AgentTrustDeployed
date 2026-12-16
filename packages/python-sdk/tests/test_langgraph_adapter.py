"""Regression tests for the LangGraph / LangChain adapter.

These tests use the real installed langchain-core when available and a fake
gateway transport, so they verify the schema conversion and the HTTP body sent
to the gateway without external network calls.
"""

from __future__ import annotations

import json

import httpx
import pytest

from agenttrust_sdk.adapters import langgraph as langgraph_adapter
from agenttrust_sdk.adapters.langgraph import as_langchain_tool
from agenttrust_sdk.client import AgentTrust
from agenttrust_sdk.models import ToolInfo

pytest.importorskip("langchain_core")
pytest.importorskip("pydantic")


MCP_SCHEMA = {
    "type": "object",
    "properties": {
        "url": {"type": "string", "description": "Microsoft Learn URL to fetch"},
        "query": {"type": "string"},
        "max_results": {"type": "integer", "minimum": 1, "maximum": 50},
        "include_sections": {"type": "boolean", "default": True},
        "filters": {
            "type": "object",
            "properties": {
                "locale": {"type": "string"},
                "version": {"type": "string"},
            },
            "required": ["locale"],
        },
        "tags": {"type": "array", "items": {"type": "string"}},
        "note": {"type": "string"},
    },
    "required": ["url"],
}


def _json_types(prop: dict) -> set[str]:
    if "type" in prop:
        return {prop["type"]}
    types: set[str] = set()
    for option in prop.get("anyOf", []):
        if "type" in option:
            types.add(option["type"])
    return types


def _tool(name: str = "microsoft_docs_fetch", schema: dict | None = None) -> ToolInfo:
    return ToolInfo(
        name=name,
        description="Fetch Microsoft documentation",
        input_schema=schema if schema is not None else MCP_SCHEMA,
    )


def _client_with_responses(responses: list[dict]):
    captured: list[dict] = []
    queue = list(responses)

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/tools"):
            return httpx.Response(200, json={"tools": [_tool().model_dump()]})
        captured.append(json.loads(request.content.decode("utf-8")))
        body = queue.pop(0) if queue else {"request_id": "req_1", "decision": "ALLOW"}
        return httpx.Response(200, json=body)

    client = AgentTrust(
        "http://gateway.test",
        "agent-token",
        transport=httpx.MockTransport(handler),
    )
    return client, captured


def test_preserves_mcp_schema_required_and_properties():
    client, _ = _client_with_responses([])
    tool = as_langchain_tool(client, _tool())
    schema = tool.tool_call_schema.model_json_schema()

    assert set(schema["properties"]) == set(MCP_SCHEMA["properties"])
    assert schema["required"] == ["url"]
    assert schema["properties"]["url"]["type"] == "string"
    assert _json_types(schema["properties"]["max_results"]) == {"integer", "null"}
    assert _json_types(schema["properties"]["include_sections"]) == {"boolean", "null"}
    assert schema["properties"]["include_sections"]["default"] is True
    assert _json_types(schema["properties"]["tags"]) == {"array", "null"}
    nested = schema["$defs"]["microsoft_docs_fetchArgs_filters"]
    assert set(nested["properties"]) == {"locale", "version"}
    assert nested["required"] == ["locale"]
    client.close()


def test_string_numeric_nested_optional_and_multiple_arguments_reach_gateway():
    client, captured = _client_with_responses(
        [
            {"request_id": "req_1", "decision": "ALLOW", "execution_status": "EXECUTED", "result": {"ok": True}},
            {"request_id": "req_2", "decision": "ALLOW", "execution_status": "EXECUTED", "result": {"ok": True}},
        ]
    )
    tool = as_langchain_tool(client, _tool())

    result = tool.invoke(
        {
            "url": "https://learn.microsoft.com/azure",
            "query": "mcp",
            "max_results": 3,
            "include_sections": False,
            "filters": {"locale": "en-us", "version": "2024"},
            "tags": ["azure", "mcp"],
        }
    )
    assert json.loads(result)["decision"] == "ALLOW"
    assert captured[0]["tool"] == "microsoft_docs_fetch"
    assert captured[0]["arguments"] == {
        "url": "https://learn.microsoft.com/azure",
        "query": "mcp",
        "max_results": 3,
        "include_sections": False,
        "filters": {"locale": "en-us", "version": "2024"},
        "tags": ["azure", "mcp"],
    }

    # Only the required argument plus one optional argument. The schema
    # default (include_sections=True) may be filled in; unset options are dropped.
    tool.invoke({"url": "https://learn.microsoft.com/sql", "note": "short"})
    assert captured[1]["arguments"] == {
        "url": "https://learn.microsoft.com/sql",
        "include_sections": True,
        "note": "short",
    }
    client.close()


def test_invalid_input_is_rejected_before_calling_gateway():
    client, captured = _client_with_responses([])
    tool = as_langchain_tool(client, _tool())

    with pytest.raises(Exception):
        tool.invoke({"query": "missing required url"})
    with pytest.raises(Exception):
        tool.invoke({"url": "https://learn.microsoft.com", "max_results": "not-a-number"})
    with pytest.raises(Exception):
        tool.invoke({"url": "https://learn.microsoft.com", "filters": {"version": "2024"}})
    assert captured == []
    client.close()


@pytest.mark.parametrize(
    ("decision", "execution_status"),
    [
        ("ALLOW", "EXECUTED"),
        ("DENY", "NOT_EXECUTED"),
        ("REQUIRE_APPROVAL", "PENDING_APPROVAL"),
    ],
)
def test_gateway_decisions_are_returned_to_langchain(decision, execution_status):
    client, captured = _client_with_responses(
        [{"request_id": "req_1", "decision": decision, "execution_status": execution_status}]
    )
    tool = as_langchain_tool(client, _tool())
    payload = json.loads(tool.invoke({"url": "https://learn.microsoft.com/api/mcp"}))
    assert payload["decision"] == decision
    assert payload["execution_status"] == execution_status
    assert captured[0]["arguments"]["url"] == "https://learn.microsoft.com/api/mcp"
    assert "max_results" not in captured[0]["arguments"]
    client.close()


def test_as_langgraph_tools_uses_gateway_tool_list():
    client, _ = _client_with_responses([])
    tools = langgraph_adapter.as_langgraph_tools(client)
    assert [t.name for t in tools] == ["microsoft_docs_fetch"]
    assert "url" in tools[0].tool_call_schema.model_json_schema()["properties"]
    client.close()


def test_empty_schema_still_produces_valid_tool():
    client, _ = _client_with_responses([])
    tool = as_langchain_tool(client, _tool(name="ping", schema={}))
    schema = tool.tool_call_schema.model_json_schema()
    assert schema.get("properties", {}) == {}
    client.close()
