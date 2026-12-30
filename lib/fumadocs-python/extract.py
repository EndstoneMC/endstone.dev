# /// script
# requires-python = ">=3.11"
# dependencies = ["black==26.12.0", "griffe==2.5.0", "griffe-endstone==0.1.1"]
# ///
"""Print the pages of a package's public modules as JSON, an Api of lib/api-reference/types.ts."""

import json
import sys
import zlib
from contextlib import suppress
from urllib.request import Request, urlopen

import black
import griffe

# the server's own launcher, not for plugins
EXCLUDED = {"endstone.cli"}
INVENTORIES = ["https://docs.python.org/3/", "https://numpy.org/doc/stable/"]
LINE_LENGTH = 60


def inventory(site):
    """The address of each Python name in the objects.inv of a Sphinx site."""
    # some sites refuse urllib's default name
    request = Request(f"{site}objects.inv", headers={"User-Agent": "fumadocs-python"})
    try:
        with urlopen(request, timeout=60) as response:
            *_, body = response.read().split(b"\n", 4)
    except OSError as error:
        sys.exit(f"fumadocs-python: {request.full_url}: {error}")
    addresses = {}
    for line in zlib.decompress(body).decode().splitlines():
        name, role, _, address, _ = line.split(" ", 4)
        if role.startswith("py:") and role != "py:module":
            addresses[name] = site + address.replace("$", name)
    return addresses


def text(value):
    return [{"kind": "text", "value": value}] if value else []


def typed(annotation, description):
    return {"annotation": brief(annotation), "docstring": text(description), "links": links_of(annotation)}


def docs_of(obj):
    """The docstring's own sections, then what it says about each parameter or attribute, the return value and errors."""
    docstring, items, returns, throws = [], {}, "", []
    for section in obj.docstring.parsed if obj.docstring else []:
        if section.kind in ("parameters", "attributes"):
            items |= {item.name: item.description for item in section.value}
        elif section.kind == "returns":
            returns = " ".join(item.description for item in section.value)
        elif section.kind == "raises":
            throws += [typed(item.annotation, item.description) for item in section.value]
        else:
            docstring.append(section)
    return docstring, items, returns, throws


def link_to(expression):
    """Where a name is documented: `ref:` and the path of a class here, or an address on another site."""
    path = expression.canonical_path
    if path.startswith(f"{package.name}."):
        # endstone._python is compiled, so its names are not in the source
        with suppress(KeyError):
            path = package[path.removeprefix(f"{package.name}.")].canonical_path
    return f"ref:{homes[path]}" if path in homes else external.get(path)


def parts_of(expression):
    if not isinstance(expression, griffe.Expr):
        return [expression] if expression else []
    expression = expression.modernize()
    if isinstance(expression, griffe.ExprAttribute):
        expression = expression.last
    if isinstance(expression, griffe.ExprName):
        return [expression]
    return [part for child in expression.iterate(flat=False) for part in parts_of(child)]


def brief(annotation):
    return "".join(part.canonical_name if isinstance(part, griffe.ExprName) else part for part in parts_of(annotation))


def links_of(*expressions):
    names = [part for e in expressions for part in parts_of(e) if isinstance(part, griffe.ExprName)]
    links = {name.canonical_name: link_to(name) for name in names}
    return {name: link for name, link in links.items() if link}


def formatted(code):
    return black.format_str(code, mode=black.Mode(line_length=LINE_LENGTH)).strip()


def signature(func):
    is_constructor = func.name == "__init__"
    parameters = [
        griffe.Parameter(p.name, annotation=brief(p.annotation) or None, kind=p.kind, default=p.default)
        for p in func.parameters
    ]
    code = griffe.Function(
        func.name,
        parameters=griffe.Parameters(*parameters),
        returns=brief(func.returns) or None,
        parent=func.parent,
    ).signature(name=func.parent.name if is_constructor else func.name, return_type=not is_constructor)
    if len(code) < LINE_LENGTH:
        return code
    return formatted(f"def {code}: pass").removeprefix("def ").removesuffix(":\n    pass")


def declaration(attr):
    code = attr.name
    if attr.annotation:
        code += f": {brief(attr.annotation)}"
    if attr.value:
        code += f" = {attr.value}"
    return code if len(code) < LINE_LENGTH else formatted(code)


def parameter(item, description):
    return {"name": item.name, "value": str(item.default or ""), **typed(item.annotation, description)}


def function(func):
    docstring, descriptions, returns, throws = docs_of(func)
    parameters = [p for p in func.parameters if p.name not in ("self", "cls")]
    return {
        "name": func.name,
        "kind": "constructor" if func.name == "__init__" else "function",
        "labels": [label for label in ("staticmethod",) if label in func.labels],
        "isProtected": False,
        "signature": signature(func),
        "links": links_of(func.returns, *(p.annotation for p in parameters)),
        "docstring": docstring,
        "parameters": [parameter(p, descriptions.get(p.name)) for p in parameters],
        "returns": None if str(func.returns) == "None" else typed(func.returns, returns),
        "throws": throws,
    }


def attribute(attr, enum, description):
    docstring, _, returns, throws = docs_of(attr)
    value = attr.value.iterate() if isinstance(attr.value, griffe.Expr) else []
    return {
        "name": attr.name,
        "kind": "enumerator" if enum else "attribute",
        "labels": ["read-only"] if "property" in attr.labels and "writable" not in attr.labels else [],
        "isProtected": False,
        "declaration": declaration(attr),
        "annotation": brief(attr.annotation),
        "value": str(attr.value or ""),
        "docstring": docstring or text(description),
        "links": links_of(attr.annotation, *value),
        "returns": typed(attr.annotation, returns) if returns else None,
        "throws": throws,
    }


def declared(scope, kind):
    """The public members of one kind by name, a re-exported one as what it stands for."""
    for name, member in scope.members.items():
        if (name == "__init__" or not name.startswith("_")) and member.is_public and member.kind.value == kind:
            yield name, member.final_target if member.is_alias else member


def members_of(scope, enum=False):
    docstring, descriptions, *_ = docs_of(scope)
    return {
        "docstring": docstring,
        "attributes": [attribute(attr, enum, descriptions.get(name)) for name, attr in declared(scope, "attribute")],
        # griffe_endstone puts the overloads of a stub on its member, griffe alone needs an implementation for that
        "functions": [
            function(func) for _, member in declared(scope, "function") for func in member.overloads or [member]
        ],
    }


def class_(cls, name, path):
    return {
        "kind": "class",
        "name": name,
        "path": path,
        # the full name, as old links have it
        "anchor": path,
        "declaration": "",
        "summary": " ".join(cls.docstring.value.split("\n\n")[0].split()) if cls.docstring else "",
        "bases": [{"name": brief(base), "url": link_to(base), "title": base.canonical_path} for base in cls.bases],
        "ancestors": [homes[base.path] for base in cls.mro() if base.path in homes],
        "templateParameters": [],
        **members_of(cls, enum=any(base.canonical_path.startswith("enum.") for base in cls.bases)),
    }


def modules_of(module):
    yield module
    for _, child in declared(module, "module"):
        if child.path not in EXCLUDED:
            yield from modules_of(child)


def classes_of(scope, prefix=""):
    for name, cls in declared(scope, "class"):
        yield prefix + name, cls
        yield from classes_of(cls, f"{prefix}{name}.")


def page(module):
    classes = [(name, cls, f"{module.path}.{name}") for name, cls in classes_of(module)]
    return {
        "path": module.path.replace(".", "/"),
        "title": module.name,
        "scope": f"{module.path}.",
        "classes": [class_(cls, name, path) for name, cls, path in classes if homes[cls.path] == path],
        "macros": [],
        **members_of(module),
    }


search_path, name = sys.argv[1:]
package = griffe.load(
    name,
    search_paths=[search_path],
    docstring_parser="google",
    docstring_options={"returns_named_value": False},
    allow_inspection=False,
    extensions=griffe.load_extensions("griffe_endstone"),
)
external = {name: address for site in INVENTORIES for name, address in inventory(site).items()}
modules = sorted(modules_of(package), key=lambda module: module.path.count("."))
# a class is documented once, in the outermost module that exports it
homes = {}
for module in modules:
    for name, cls in classes_of(module):
        homes.setdefault(cls.path, f"{module.path}.{name}")
pages = [page(module) for module in modules]
# a module can have nothing left of its own, as endstone.metrics.charts
pages = [page for page in pages if page["classes"] or page["attributes"] or page["functions"]]
json.dump({page.pop("path"): page for page in pages}, sys.stdout, cls=griffe.JSONEncoder, full=True)
