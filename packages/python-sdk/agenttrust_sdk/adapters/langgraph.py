"""LangGraph / LangChain tool adapter.

LangChain is an optional dependency. Import errors are surfaced with an
installation hint instead of failing at module import time.

The adapter preserves the tool's JSON input schema (the MCP schema stored on
the gateway tool) so LangGraph/LangChain can present the real arguments to the
model and validate them before calling AgentTrust.
"""

from __future__ import annotations

from typing import Any, Literal, Optional

from agenttrust_sdk.client import AgentTrust
from agenttrust_sdk.models import ToolInfo


def _field_type(prop: dict[str, Any], name: str, model_name: str):
    """Map a JSON-schema property to a Python type annotation."""
    from pydantic import BaseModel, Field

    nullable = prop.get("nullable") is True
    enum = prop.get("enum")
    prop_type = prop.get("type")

    if isinstance(prop_type, list):
        nullable = nullable or "null" in prop_type
        non_null = [t for t in prop_type if t != "null"]
        prop_type = non_null[0] if non_null else "string"

    if enum:
        literal_values = tuple(enum)
        annotation = Literal[literal_values]  # type: ignore[valid-type]
    elif prop_type == "string":
        annotation = str
    elif prop_type == "integer":
        annotation = int
    elif prop_type == "number":
        annotation = float
    elif prop_type == "boolean":
        annotation = bool
    elif prop_type == "object":
        nested_schema = dict(prop)
        nested_schema.setdefault("type", "object")
        annotation = _model_from_schema(f"{model_name}_{name}", nested_schema)
    elif prop_type == "array":
        item_schema = prop.get("items") or {}
        if isinstance(item_schema, dict) and item_schema:
            item_type = _field_type(item_schema, f"{name}_item", model_name)
        else:
            item_type = Any
        annotation = list[item_type]
    else:
        annotation = Any

    if nullable:
        annotation = Optional[annotation]
    return annotation


def _model_from_schema(model_name: str, schema: dict[str, Any] | None):
    """Build a Pydantic model that mirrors a JSON-schema object."""
    from pydantic import BaseModel, ConfigDict, Field, create_model

    schema = schema if isinstance(schema, dict) else {}
    properties: dict[str, Any] = schema.get("properties") or {}
    required = set(schema.get("required") or [])
    fields: dict[str, Any] = {}

    safe_name = "".join(c if c.isalnum() or c == "_" else "_" for c in model_name) or "Tool"
    if safe_name[0].isdigit():
        safe_name = f"T_{safe_name}"

    for prop_name, prop in properties.items():
        if not isinstance(prop, dict):
            prop = {}
        annotation = _field_type(prop, prop_name, safe_name)
        if prop_name in required:
            default: Any = prop.get("default", ...)
        else:
            annotation = Optional[annotation]
            default = prop.get("default", None)
        kwargs: dict[str, Any] = {}
        if isinstance(prop.get("description"), str) and prop["description"]:
            kwargs["description"] = prop["description"]
        fields[prop_name] = (annotation, Field(default, **kwargs))

    class _SchemaModel(BaseModel):
        model_config = ConfigDict(extra="allow")

    return create_model(safe_name, __base__=_SchemaModel, **fields)


def _args_schema(tool: ToolInfo):
    """Turn ``tool.input_schema`` into an ``args_schema`` LangChain accepts."""
    schema = tool.input_schema if isinstance(tool.input_schema, dict) else {}
    if not schema.get("properties"):
        schema = {"type": "object", "properties": {}}
    return _model_from_schema(f"{tool.name}Args", schema)


def _to_jsonable(value: Any) -> Any:
    """Convert validated Pydantic values back to plain JSON values."""
    if hasattr(value, "model_dump"):
        return {
            key: _to_jsonable(item)
            for key, item in value.model_dump(exclude_none=True).items()
        }
    if isinstance(value, dict):
        return {key: _to_jsonable(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_to_jsonable(item) for item in value]
    return value


def as_langchain_tool(client: AgentTrust, tool: ToolInfo):
    """Wrap a single AgentTrust tool as a LangChain ``StructuredTool``.

    The original tool input schema is preserved. Arguments are passed to the
    gateway exactly as the tool declares them; the gateway remains the only
    place that authorizes and executes the call.
    """
    try:
        from langchain_core.tools import StructuredTool
    except ImportError as exc:  # pragma: no cover - optional dependency
        raise ImportError(
            "langchain-core is required for the LangGraph adapter: pip install langchain-core"
        ) from exc

    args_schema = _args_schema(tool)

    def _run(**kwargs: Any) -> str:
        arguments = {
            key: _to_jsonable(value)
            for key, value in kwargs.items()
            if value is not None
        }
        result = client.execute(tool.name, arguments)
        return result.model_dump_json()

    return StructuredTool.from_function(
        func=_run,
        name=tool.name,
        description=tool.description or tool.name,
        args_schema=args_schema,
    )


def as_langgraph_tools(client: AgentTrust) -> list:
    return [as_langchain_tool(client, tool) for tool in client.tools()]
