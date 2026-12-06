#!/usr/bin/env python3
"""Check a skill folder (or SKILL.md) against the Agent Skills specification.

Usage: python check_skill.py <skill-folder-or-SKILL.md> [...]
Prints one "ERROR:" or "WARNING:" line per problem. Exits 1 if any error was found.
"""
import re
import sys
from pathlib import Path

NAME = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
KNOWN = {"name", "description", "license", "compatibility", "metadata", "allowed-tools"}
MAX_LINES, MAX_TOKENS = 500, 5000


def parse_yaml(text):
    try:
        import yaml  # type: ignore
    except ImportError:
        return parse_simple(text)
    data = yaml.safe_load(text)
    if not isinstance(data, dict):
        raise ValueError("frontmatter is not a set of key: value pairs")
    return data


def scalar(value):
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        return value[1:-1]
    if re.fullmatch(r"-?\d+(\.\d+)?", value):
        return float(value) if "." in value else int(value)
    if ": " in value:
        raise ValueError(f'unquoted ": " in value "{value}"; wrap the value in double quotes')
    return value


def parse_simple(text):
    """Enough YAML for skill frontmatter, used when PyYAML is not installed."""
    data, key, block = {}, None, None
    for line in text.splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if line[0] in " \t" and key:
            item = line.strip()
            if block is not None:
                block.append(item)
                data[key] = " ".join(block)
            elif item.startswith("- "):
                data[key] = (data[key] if isinstance(data[key], list) else []) + [scalar(item[2:])]
            elif ":" in item:
                sub, _, val = item.partition(":")
                data[key] = (data[key] if isinstance(data[key], dict) else {}) | {sub.strip(): scalar(val)}
            continue
        match = re.match(r"^([A-Za-z0-9_-]+):(.*)$", line)
        if not match:
            raise ValueError(f'cannot read line "{line}"')
        key, value = match.group(1), match.group(2).strip()
        block = [] if value[:1] in (">", "|") else None
        data[key] = "" if block is not None or value == "" else scalar(value)
    return data


def check(path):
    path = Path(path)
    file = path / "SKILL.md" if path.is_dir() else path
    folder = file.parent.name
    errors, warnings = [], []
    if not file.is_file():
        return [f"{file} does not exist"], []

    text = file.read_text(encoding="utf-8")
    match = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n?(.*)$", text, re.S)
    if not match:
        return ["SKILL.md must start with YAML frontmatter between --- lines"], []
    try:
        data = parse_yaml(match.group(1))
    except Exception as error:  # noqa: BLE001 - report any parse failure
        return [f"frontmatter YAML does not parse: {error}"], []
    body = match.group(2)

    name, description = data.get("name"), data.get("description")
    if not isinstance(description, str) or not description.strip():
        errors.append("description is missing or empty; agents cannot decide when to load the skill")
    elif len(description) > 1024:
        errors.append(f"description is {len(description)} characters; the limit is 1024")
    if not isinstance(name, str) or not name.strip():
        errors.append("name is missing or empty")
    else:
        if len(name) > 64:
            warnings.append(f"name is {len(name)} characters; the limit is 64")
        if not NAME.match(name):
            warnings.append("name should use only a-z, 0-9 and single hyphens, not at the start or end")
        if name != folder:
            warnings.append(f'name "{name}" does not match the folder "{folder}" (report it; do not rename)')

    for key, limit in (("license", None), ("compatibility", 500)):
        if key in data:
            value = data[key]
            if not isinstance(value, str) or not value.strip():
                warnings.append(f"{key} should be non-empty text")
            elif limit and len(value) > limit:
                warnings.append(f"{key} is {len(value)} characters; the limit is {limit}")
    if "metadata" in data:
        meta = data["metadata"]
        if not isinstance(meta, dict):
            warnings.append("metadata should be a key: value mapping")
        elif any(not isinstance(v, str) for v in meta.values()):
            warnings.append('metadata values should be strings; quote numbers like version: "1.0"')
    if "allowed-tools" in data and not isinstance(data["allowed-tools"], str):
        warnings.append("allowed-tools should be one space-separated string")
    for key in data:
        if key not in KNOWN:
            warnings.append(f'"{key}" is not a specification field; keep it if a client needs it, else move it under metadata')

    lines, tokens = body.count("\n") + 1, len(body) // 4
    if lines > MAX_LINES or tokens > MAX_TOKENS:
        warnings.append(
            f"body is {lines} lines, about {tokens} tokens; keep it under {MAX_LINES} lines and {MAX_TOKENS} tokens "
            "by moving detail into references/"
        )
    for ref in sorted(set(re.findall(r"\b((?:references|scripts|assets)/[\w./-]*\w)", body))):
        if ".." not in ref and not (file.parent / ref).exists():
            warnings.append(f"SKILL.md mentions {ref}, but the file does not exist")
    return errors, warnings


def main(paths):
    if not paths:
        print(__doc__.strip())
        return 2
    failed = False
    for path in paths:
        errors, warnings = check(path)
        failed |= bool(errors)
        for message in errors:
            print(f"ERROR: {path}: {message}")
        for message in warnings:
            print(f"WARNING: {path}: {message}")
        if not errors and not warnings:
            print(f"OK: {path}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
