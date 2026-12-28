"""Worker tasks. Each has run(ctx, payload) -> JSON result and never touches the database."""
import importlib


class Permanent(RuntimeError):
    """Retrying cannot help."""


def load(name):
    return importlib.import_module("." + {"import": "importer"}.get(name, name), __name__)
