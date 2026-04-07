import pytest
from pathlib import Path


@pytest.fixture
def wiki_path(tmp_path: Path) -> Path:
    """Provides a temporary directory for wiki tests."""
    return tmp_path / "test-wiki"
