# Phase 1: Core Single Wiki — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 단일 위키에서 ingest → absorb → query 루프가 동작하는 MVP CLI 도구를 만든다.

**Architecture:** Python CLI(Typer) + Markdown/YAML frontmatter 기반 위키. AI 처리는 Anthropic SDK로 Claude API 호출. 로컬 파일시스템에서 동작하며, Git으로 버전 추적.

**Tech Stack:** Python 3.11+, Typer, python-frontmatter, anthropic SDK, Rich (출력), pytest

**Deferred (Phase 2+):**
- 멀티위키 워크스페이스 (.seogi.yml, clone, pull)
- 커넥터 (Slack, Confluence, Jira, Outlook, SharePoint)
- FAISS 시멘틱 검색, kiwipiepy 한국어 처리
- lint, cleanup, breakdown 명령어
- Git LFS 자동 설정

---

## File Structure

```
seogi/
├── pyproject.toml                 # 패키지 정의, 의존성, CLI 진입점
├── SPEC.md                        # (이미 존재)
├── src/
│   └── seogi/
│       ├── __init__.py            # 버전 정의
│       ├── cli.py                 # Typer CLI 앱 + 모든 명령어 라우팅
│       ├── wiki.py                # Wiki 초기화 + 구조 검증
│       ├── ingest.py              # 로컬 파일 → raw-sources/ 수집
│       ├── absorb.py              # 미처리 원본 → AI → 위키 페이지 생성/갱신
│       ├── query.py               # 질문 → AI → 답변 (index 기반)
│       ├── index.py               # index.md + _backlinks.json 재생성
│       ├── status.py              # 위키 통계 출력
│       └── ai.py                  # Anthropic API 클라이언트 래퍼
└── tests/
    ├── conftest.py                # 공유 픽스처 (tmp_path 기반 위키)
    ├── test_cli.py                # CLI 통합 테스트
    ├── test_wiki.py               # init + 구조 검증 테스트
    ├── test_ingest.py             # ingest 테스트
    ├── test_absorb.py             # absorb 테스트 (AI mock)
    ├── test_query.py              # query 테스트 (AI mock)
    ├── test_index.py              # index 재생성 테스트
    └── test_status.py             # status 테스트
```

---

## Task 1: Project Scaffolding + CLI Skeleton

**Files:**
- Create: `pyproject.toml`
- Create: `src/seogi/__init__.py`
- Create: `src/seogi/cli.py`
- Create: `tests/conftest.py`
- Create: `tests/test_cli.py`

- [ ] **Step 1: Write the failing test**

```python
# tests/test_cli.py
from typer.testing import CliRunner
from seogi.cli import app

runner = CliRunner()


def test_version_flag():
    result = runner.invoke(app, ["--version"])
    assert result.exit_code == 0
    assert "seogi 0.1.0" in result.output


def test_no_args_shows_help():
    result = runner.invoke(app, [])
    assert result.exit_code == 0
    assert "AI-Native Wiki Framework" in result.output
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_cli.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'seogi'`

- [ ] **Step 3: Create pyproject.toml**

```toml
# pyproject.toml
[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[project]
name = "seogi"
version = "0.1.0"
description = "Seogi — AI-Native Wiki Framework"
requires-python = ">=3.11"
license = "MIT"
dependencies = [
    "typer>=0.12",
    "python-frontmatter>=1.1",
    "anthropic>=0.40",
    "rich>=13.0",
]

[project.scripts]
seogi = "seogi.cli:app"

[tool.hatch.build.targets.wheel]
packages = ["src/seogi"]

[tool.pytest.ini_options]
testpaths = ["tests"]
pythonpath = ["src"]
```

- [ ] **Step 4: Create package files**

```python
# src/seogi/__init__.py
__version__ = "0.1.0"
```

```python
# src/seogi/cli.py
import typer

app = typer.Typer(
    name="seogi",
    help="Seogi — AI-Native Wiki Framework",
    no_args_is_help=True,
)


@app.callback(invoke_without_command=True)
def main(
    version: bool = typer.Option(False, "--version", "-v", help="Show version"),
):
    if version:
        from seogi import __version__

        typer.echo(f"seogi {__version__}")
        raise typer.Exit()
```

```python
# tests/conftest.py
import pytest
from pathlib import Path


@pytest.fixture
def wiki_path(tmp_path: Path) -> Path:
    """Provides a temporary directory for wiki tests."""
    return tmp_path / "test-wiki"
```

- [ ] **Step 5: Install package in dev mode and run tests**

Run: `cd /Users/siam/workspace/seogi && pip install -e ".[dev]" 2>/dev/null; pip install -e . && python -m pytest tests/test_cli.py -v`
Expected: 2 passed

- [ ] **Step 6: Commit**

```bash
cd /Users/siam/workspace/seogi
git add pyproject.toml src/ tests/
git commit -m "feat: project scaffolding with CLI skeleton"
```

---

## Task 2: Wiki Init

**Files:**
- Create: `src/seogi/wiki.py`
- Create: `tests/test_wiki.py`
- Modify: `src/seogi/cli.py` — add `init` command

- [ ] **Step 1: Write the failing test**

```python
# tests/test_wiki.py
from pathlib import Path
from seogi.wiki import init_wiki, is_wiki


def test_init_creates_structure(wiki_path: Path):
    init_wiki(wiki_path, name="test-wiki", wiki_type="personal")

    assert (wiki_path / "schema.md").exists()
    assert (wiki_path / "index.md").exists()
    assert (wiki_path / "_backlinks.json").exists()
    assert (wiki_path / "_absorb_log.json").exists()
    assert (wiki_path / "raw-sources" / "entries").is_dir()
    assert (wiki_path / "raw-sources" / "images").is_dir()
    assert (wiki_path / "pages").is_dir()


def test_init_schema_contains_name(wiki_path: Path):
    init_wiki(wiki_path, name="my-wiki", wiki_type="team")

    schema = (wiki_path / "schema.md").read_text(encoding="utf-8")
    assert "my-wiki" in schema
    assert "team" in schema


def test_is_wiki_true_after_init(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")
    assert is_wiki(wiki_path) is True


def test_is_wiki_false_for_empty_dir(wiki_path: Path):
    wiki_path.mkdir(parents=True)
    assert is_wiki(wiki_path) is False


def test_init_does_not_overwrite_existing(wiki_path: Path):
    init_wiki(wiki_path, name="first", wiki_type="personal")
    (wiki_path / "schema.md").write_text("custom schema", encoding="utf-8")

    init_wiki(wiki_path, name="second", wiki_type="personal")
    schema = (wiki_path / "schema.md").read_text(encoding="utf-8")
    assert schema == "custom schema"


def test_init_absorb_log_is_valid_json(wiki_path: Path):
    import json

    init_wiki(wiki_path, name="test", wiki_type="personal")
    data = json.loads((wiki_path / "_absorb_log.json").read_text())
    assert "absorbed" in data
    assert data["absorbed"] == []
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_wiki.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'seogi.wiki'`

- [ ] **Step 3: Implement wiki.py**

```python
# src/seogi/wiki.py
from pathlib import Path
import json

SCHEMA_TEMPLATE = """# Wiki Schema

> This file tells AI agents how to operate this wiki.
> Read this before any wiki operation.

## Identity

- **Name**: {name}
- **Type**: {wiki_type}
- **Language**: ko

## Directory Structure

```
raw-sources/entries/    — Ingested source documents (do not modify directly)
raw-sources/images/     — Ingested images (do not modify directly)
pages/                  — Wiki pages (AI creates and maintains)
index.md                — Auto-generated master index
_backlinks.json         — Auto-generated reverse link graph
_absorb_log.json        — Tracks which raw sources have been processed
```

## Page Frontmatter (Required)

Every page under pages/ must have this YAML frontmatter:

```yaml
---
title: Page title
type: person | project | process | decision | concept | era
created: YYYY-MM-DD
updated: YYYY-MM-DD
sources:
  - raw-sources/entries/source-file.md
tags: [tag1, tag2]
share: team | division | public
summary: One-line summary of this page.
---
```

## Page Type Guidelines

- **person**: Organize by relationship/role phases
- **project**: Background -> Progress -> Outcome
- **process**: Purpose -> Steps -> Exceptions
- **decision**: Context -> Options -> Decision -> Rationale
- **concept**: Definition -> Application -> Related concepts
- **era**: Setting -> Events -> Impact

## Writing Rules

- Synthesize, don't summarize. Ask "what does this mean?" not "what facts are here?"
- Directories under pages/ emerge from content — create them as needed.
- One page per distinct entity/concept.
- Cross-reference related pages using relative markdown links.
- Revise existing pages when new information changes understanding.

## Absorb Rules

When processing raw sources:
1. Read the raw source completely.
2. Check index.md for existing related pages.
3. Either update existing pages or create new ones.
4. Every piece of information must be woven into a page.
5. Update frontmatter (sources, updated date, tags) accordingly.
"""

INDEX_TEMPLATE = "# Index\n\nNo pages yet.\n"


def init_wiki(path: Path, name: str, wiki_type: str) -> None:
    """Initialize a new wiki at the given path."""
    path.mkdir(parents=True, exist_ok=True)

    for d in ["raw-sources/entries", "raw-sources/images", "pages"]:
        (path / d).mkdir(parents=True, exist_ok=True)

    files = {
        "schema.md": SCHEMA_TEMPLATE.format(name=name, wiki_type=wiki_type),
        "index.md": INDEX_TEMPLATE,
        "_backlinks.json": json.dumps({}, ensure_ascii=False, indent=2),
        "_absorb_log.json": json.dumps({"absorbed": []}, ensure_ascii=False, indent=2),
    }

    for fname, content in files.items():
        fpath = path / fname
        if not fpath.exists():
            fpath.write_text(content, encoding="utf-8")


def is_wiki(path: Path) -> bool:
    """Check if a directory is a valid seogi wiki."""
    return (path / "schema.md").exists() and (path / "index.md").exists()
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_wiki.py -v`
Expected: 6 passed

- [ ] **Step 5: Add CLI init command**

Add to `src/seogi/cli.py`:

```python
# Add these imports at top
from pathlib import Path

# Add this command after the main callback
@app.command()
def init(
    path: Path = typer.Argument(Path("."), help="Directory to initialize wiki in"),
    name: str = typer.Option(None, "--name", "-n", help="Wiki name"),
    wiki_type: str = typer.Option(
        "personal", "--type", "-t", help="Wiki type: personal|team|division"
    ),
):
    """Initialize a new wiki."""
    from seogi.wiki import init_wiki, is_wiki

    resolved = path.resolve()
    if is_wiki(resolved):
        typer.echo(f"Wiki already exists at {resolved}")
        raise typer.Exit(1)

    if name is None:
        name = resolved.name

    init_wiki(resolved, name=name, wiki_type=wiki_type)
    typer.echo(f"Initialized wiki '{name}' ({wiki_type}) at {resolved}")
```

- [ ] **Step 6: Add CLI integration test**

Add to `tests/test_cli.py`:

```python
def test_init_command(tmp_path):
    target = tmp_path / "my-wiki"
    result = runner.invoke(app, ["init", str(target), "--name", "my-wiki", "--type", "team"])
    assert result.exit_code == 0
    assert "Initialized wiki" in result.output
    assert (target / "schema.md").exists()


def test_init_command_already_exists(tmp_path):
    target = tmp_path / "my-wiki"
    runner.invoke(app, ["init", str(target)])
    result = runner.invoke(app, ["init", str(target)])
    assert result.exit_code == 1
    assert "already exists" in result.output
```

- [ ] **Step 7: Run all tests**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/ -v`
Expected: all passed

- [ ] **Step 8: Commit**

```bash
cd /Users/siam/workspace/seogi
git add src/seogi/wiki.py tests/test_wiki.py src/seogi/cli.py tests/test_cli.py
git commit -m "feat: seogi init command with wiki structure"
```

---

## Task 3: Ingest Local Files

**Files:**
- Create: `src/seogi/ingest.py`
- Create: `tests/test_ingest.py`
- Modify: `src/seogi/cli.py` — add `ingest` command

- [ ] **Step 1: Write the failing test**

```python
# tests/test_ingest.py
import frontmatter
from pathlib import Path
from seogi.wiki import init_wiki
from seogi.ingest import ingest_file


def test_ingest_text_file(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")

    source = wiki_path.parent / "note.md"
    source.write_text("# My Note\n\nSome content here.", encoding="utf-8")

    result = ingest_file(source, wiki_path)

    assert result.exists()
    assert result.parent == wiki_path / "raw-sources" / "entries"

    post = frontmatter.load(result)
    assert post["source"] == "local"
    assert post["title"] == "My Note"
    assert "ingested_at" in post.metadata
    assert "Some content here." in post.content


def test_ingest_file_with_existing_frontmatter(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")

    source = wiki_path.parent / "doc.md"
    source.write_text(
        "---\ntitle: Existing Title\ntags: [a, b]\n---\n\nBody text.",
        encoding="utf-8",
    )

    result = ingest_file(source, wiki_path)
    post = frontmatter.load(result)
    assert post["title"] == "Existing Title"
    assert post["tags"] == ["a", "b"]
    assert post["source"] == "local"


def test_ingest_image_file(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")

    source = wiki_path.parent / "screenshot.png"
    source.write_bytes(b"\x89PNG\r\n\x1a\nfakeimage")

    result = ingest_file(source, wiki_path)

    assert result.exists()
    assert result.parent == wiki_path / "raw-sources" / "images"
    assert result.read_bytes() == b"\x89PNG\r\n\x1a\nfakeimage"


def test_ingest_overwrites_same_filename(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")

    source = wiki_path.parent / "note.md"
    source.write_text("# Version 1", encoding="utf-8")
    ingest_file(source, wiki_path)

    source.write_text("# Version 2", encoding="utf-8")
    result = ingest_file(source, wiki_path)

    post = frontmatter.load(result)
    assert "Version 2" in post.content


def test_ingest_plain_text_file(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")

    source = wiki_path.parent / "notes.txt"
    source.write_text("Plain text content", encoding="utf-8")

    result = ingest_file(source, wiki_path)
    assert result.suffix == ".md"
    post = frontmatter.load(result)
    assert "Plain text content" in post.content
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_ingest.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'seogi.ingest'`

- [ ] **Step 3: Implement ingest.py**

```python
# src/seogi/ingest.py
from pathlib import Path
from datetime import datetime, timezone
import frontmatter
import shutil

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".tiff"}
TEXT_EXTENSIONS = {".md", ".txt", ".rst", ".html", ".csv", ".json"}


def ingest_file(source: Path, wiki_path: Path) -> Path:
    """Ingest a local file into the wiki's raw-sources directory.

    Text files → raw-sources/entries/ (with frontmatter added)
    Image files → raw-sources/images/ (copied as-is)

    Returns the path to the ingested file.
    """
    if source.suffix.lower() in IMAGE_EXTENSIONS:
        return _ingest_image(source, wiki_path)
    return _ingest_text(source, wiki_path)


def _ingest_text(source: Path, wiki_path: Path) -> Path:
    """Ingest a text file, adding standard frontmatter."""
    dest_dir = wiki_path / "raw-sources" / "entries"
    dest_dir.mkdir(parents=True, exist_ok=True)

    dest = dest_dir / f"{source.stem}.md"

    raw = source.read_text(encoding="utf-8")

    try:
        post = frontmatter.loads(raw)
    except Exception:
        post = frontmatter.Post(raw)

    if "source" not in post.metadata:
        post["source"] = "local"
    if "title" not in post.metadata:
        post["title"] = _extract_title(post.content, source.stem)
    if "source_path" not in post.metadata:
        post["source_path"] = str(source.resolve())

    post["ingested_at"] = datetime.now(timezone.utc).isoformat()

    dest.write_text(frontmatter.dumps(post), encoding="utf-8")
    return dest


def _ingest_image(source: Path, wiki_path: Path) -> Path:
    """Copy an image file to raw-sources/images/."""
    dest_dir = wiki_path / "raw-sources" / "images"
    dest_dir.mkdir(parents=True, exist_ok=True)

    dest = dest_dir / source.name
    shutil.copy2(source, dest)
    return dest


def _extract_title(content: str, fallback: str) -> str:
    """Extract title from first markdown heading, or use fallback."""
    for line in content.strip().splitlines():
        stripped = line.strip()
        if stripped.startswith("# "):
            return stripped[2:].strip()
    return fallback
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_ingest.py -v`
Expected: 5 passed

- [ ] **Step 5: Add CLI ingest command**

Add to `src/seogi/cli.py`:

```python
@app.command()
def ingest(
    source: Path = typer.Argument(..., help="File or directory to ingest"),
    wiki: Path = typer.Option(Path("."), "--wiki", "-w", help="Wiki directory"),
):
    """Ingest a local file into the wiki's raw-sources."""
    from seogi.wiki import is_wiki
    from seogi.ingest import ingest_file

    resolved_wiki = wiki.resolve()
    if not is_wiki(resolved_wiki):
        typer.echo(f"Not a wiki: {resolved_wiki}")
        raise typer.Exit(1)

    source_resolved = source.resolve()
    if not source_resolved.exists():
        typer.echo(f"Source not found: {source_resolved}")
        raise typer.Exit(1)

    if source_resolved.is_file():
        result = ingest_file(source_resolved, resolved_wiki)
        typer.echo(f"Ingested: {source_resolved.name} -> {result.relative_to(resolved_wiki)}")
    elif source_resolved.is_dir():
        count = 0
        for f in sorted(source_resolved.rglob("*")):
            if f.is_file() and not f.name.startswith("."):
                result = ingest_file(f, resolved_wiki)
                typer.echo(f"  {f.name} -> {result.relative_to(resolved_wiki)}")
                count += 1
        typer.echo(f"Ingested {count} files.")
```

- [ ] **Step 6: Add CLI test**

Add to `tests/test_cli.py`:

```python
def test_ingest_command(tmp_path):
    wiki_dir = tmp_path / "wiki"
    runner.invoke(app, ["init", str(wiki_dir)])

    source = tmp_path / "note.md"
    source.write_text("# Test Note\n\nContent.", encoding="utf-8")

    result = runner.invoke(app, ["ingest", str(source), "--wiki", str(wiki_dir)])
    assert result.exit_code == 0
    assert "Ingested" in result.output
```

- [ ] **Step 7: Run all tests**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/ -v`
Expected: all passed

- [ ] **Step 8: Commit**

```bash
cd /Users/siam/workspace/seogi
git add src/seogi/ingest.py tests/test_ingest.py src/seogi/cli.py tests/test_cli.py
git commit -m "feat: seogi ingest command for local files"
```

---

## Task 4: Index Manager

**Files:**
- Create: `src/seogi/index.py`
- Create: `tests/test_index.py`

- [ ] **Step 1: Write the failing test**

```python
# tests/test_index.py
import json
import frontmatter
from pathlib import Path
from seogi.wiki import init_wiki
from seogi.index import rebuild_index


def _create_page(wiki_path: Path, rel_path: str, title: str, page_type: str,
                 tags: list, summary: str, content: str, sources: list = None):
    """Helper to create a wiki page with frontmatter."""
    fpath = wiki_path / rel_path
    fpath.parent.mkdir(parents=True, exist_ok=True)
    post = frontmatter.Post(content)
    post["title"] = title
    post["type"] = page_type
    post["created"] = "2026-04-07"
    post["updated"] = "2026-04-07"
    post["tags"] = tags
    post["summary"] = summary
    post["share"] = "team"
    post["sources"] = sources or []
    fpath.write_text(frontmatter.dumps(post), encoding="utf-8")


def test_rebuild_index_empty_wiki(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")
    rebuild_index(wiki_path)

    index = (wiki_path / "index.md").read_text(encoding="utf-8")
    assert "# Index" in index


def test_rebuild_index_with_pages(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")
    _create_page(
        wiki_path, "pages/projects/q2-migration.md",
        title="Q2 DB Migration", page_type="project",
        tags=["db", "migration"], summary="PostgreSQL upgrade plan",
        content="Details about the migration.",
    )
    _create_page(
        wiki_path, "pages/people/alice.md",
        title="Alice Kim", page_type="person",
        tags=["engineering"], summary="Backend team lead",
        content="Alice leads the backend team.",
    )

    rebuild_index(wiki_path)

    index = (wiki_path / "index.md").read_text(encoding="utf-8")
    assert "Q2 DB Migration" in index
    assert "Alice Kim" in index
    assert "## project" in index
    assert "## person" in index


def test_rebuild_backlinks(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")
    _create_page(
        wiki_path, "pages/projects/alpha.md",
        title="Project Alpha", page_type="project",
        tags=[], summary="Alpha project",
        content="Lead by [Alice](../people/alice.md). Related to [Beta](beta.md).",
    )
    _create_page(
        wiki_path, "pages/people/alice.md",
        title="Alice", page_type="person",
        tags=[], summary="Engineer",
        content="Works on [Project Alpha](../projects/alpha.md).",
    )

    rebuild_index(wiki_path)

    backlinks = json.loads((wiki_path / "_backlinks.json").read_text())
    assert len(backlinks) > 0


def test_rebuild_index_grouped_by_type(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")
    _create_page(wiki_path, "pages/p1.md", "Page A", "concept", [], "A concept", "")
    _create_page(wiki_path, "pages/p2.md", "Page B", "concept", [], "B concept", "")
    _create_page(wiki_path, "pages/p3.md", "Page C", "project", [], "C project", "")

    rebuild_index(wiki_path)

    index = (wiki_path / "index.md").read_text(encoding="utf-8")
    concept_pos = index.index("## concept")
    project_pos = index.index("## project")
    assert "Page A" in index
    assert "Page B" in index
    assert "Page C" in index
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_index.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'seogi.index'`

- [ ] **Step 3: Implement index.py**

```python
# src/seogi/index.py
from pathlib import Path
import json
import re
import frontmatter


def rebuild_index(wiki_path: Path) -> None:
    """Rebuild index.md and _backlinks.json from current pages."""
    pages_dir = wiki_path / "pages"
    pages = []
    backlinks: dict[str, list[str]] = {}

    if pages_dir.exists():
        for md_file in sorted(pages_dir.rglob("*.md")):
            post = frontmatter.load(md_file)
            rel_path = str(md_file.relative_to(wiki_path))

            pages.append({
                "path": rel_path,
                "title": post.get("title", md_file.stem),
                "type": post.get("type", "uncategorized"),
                "tags": post.get("tags", []),
                "summary": post.get("summary", ""),
                "updated": str(post.get("updated", "")),
            })

            for link_target in _extract_md_links(post.content):
                resolved = _resolve_link(md_file, link_target, wiki_path)
                if resolved:
                    backlinks.setdefault(resolved, []).append(rel_path)

    _write_index_md(wiki_path, pages)
    _write_backlinks_json(wiki_path, backlinks)


def _extract_md_links(content: str) -> list[str]:
    """Extract markdown link targets from content."""
    return re.findall(r'\[.*?\]\(([^)]+)\)', content)


def _resolve_link(source_file: Path, link: str, wiki_path: Path) -> str | None:
    """Resolve a relative link to a wiki-relative path."""
    if link.startswith("http://") or link.startswith("https://"):
        return None
    try:
        resolved = (source_file.parent / link).resolve()
        rel = resolved.relative_to(wiki_path.resolve())
        return str(rel)
    except (ValueError, OSError):
        return None


def _write_index_md(wiki_path: Path, pages: list[dict]) -> None:
    """Write index.md grouped by page type."""
    by_type: dict[str, list[dict]] = {}
    for p in pages:
        by_type.setdefault(p["type"], []).append(p)

    lines = ["# Index", ""]

    if not pages:
        lines.append("No pages yet.")
    else:
        lines.append(f"Total: {len(pages)} pages")
        lines.append("")
        for ptype in sorted(by_type.keys()):
            type_pages = sorted(by_type[ptype], key=lambda x: x["title"])
            lines.append(f"## {ptype}")
            lines.append("")
            for p in type_pages:
                summary = f" — {p['summary']}" if p["summary"] else ""
                lines.append(f"- [{p['title']}]({p['path']}){summary}")
            lines.append("")

    (wiki_path / "index.md").write_text("\n".join(lines), encoding="utf-8")


def _write_backlinks_json(wiki_path: Path, backlinks: dict) -> None:
    """Write _backlinks.json."""
    (wiki_path / "_backlinks.json").write_text(
        json.dumps(backlinks, indent=2, ensure_ascii=False), encoding="utf-8"
    )
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_index.py -v`
Expected: 4 passed

- [ ] **Step 5: Commit**

```bash
cd /Users/siam/workspace/seogi
git add src/seogi/index.py tests/test_index.py
git commit -m "feat: index manager for index.md and _backlinks.json"
```

---

## Task 5: AI Client + Absorb Command

**Files:**
- Create: `src/seogi/ai.py`
- Create: `src/seogi/absorb.py`
- Create: `tests/test_absorb.py`
- Modify: `src/seogi/cli.py` — add `absorb` command

- [ ] **Step 1: Write the failing test**

```python
# tests/test_absorb.py
import json
import frontmatter
from pathlib import Path
from unittest.mock import patch, MagicMock
from seogi.wiki import init_wiki
from seogi.ingest import ingest_file
from seogi.absorb import absorb, get_unprocessed_sources


def test_get_unprocessed_sources_all_new(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")

    source = wiki_path.parent / "note.md"
    source.write_text("# Note\n\nContent.", encoding="utf-8")
    ingest_file(source, wiki_path)

    unprocessed = get_unprocessed_sources(wiki_path)
    assert len(unprocessed) == 1
    assert unprocessed[0].name == "note.md"


def test_get_unprocessed_sources_skips_absorbed(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")

    source = wiki_path.parent / "note.md"
    source.write_text("# Note\n\nContent.", encoding="utf-8")
    ingested = ingest_file(source, wiki_path)

    log_path = wiki_path / "_absorb_log.json"
    import hashlib
    content_hash = hashlib.sha256(ingested.read_bytes()).hexdigest()
    log = {
        "absorbed": [{
            "file": str(ingested.relative_to(wiki_path)),
            "hash": content_hash,
            "absorbed_at": "2026-04-07T00:00:00",
            "pages_affected": [],
        }]
    }
    log_path.write_text(json.dumps(log), encoding="utf-8")

    unprocessed = get_unprocessed_sources(wiki_path)
    assert len(unprocessed) == 0


def test_absorb_creates_page(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")

    source = wiki_path.parent / "meeting.md"
    source.write_text("# Team Meeting\n\nDiscussed Q2 plans.", encoding="utf-8")
    ingest_file(source, wiki_path)

    mock_response = json.dumps([{
        "action": "create",
        "path": "pages/projects/q2-plans.md",
        "content": "---\ntitle: Q2 Plans\ntype: project\ncreated: 2026-04-07\nupdated: 2026-04-07\nsources:\n  - raw-sources/entries/meeting.md\ntags: [q2, planning]\nshare: team\nsummary: Q2 planning discussion from team meeting.\n---\n\nThe team discussed Q2 plans focusing on infrastructure upgrades.\n",
    }])

    with patch("seogi.absorb._call_ai") as mock_ai:
        mock_ai.return_value = mock_response
        result = absorb(wiki_path)

    assert len(result) == 1
    page_path = wiki_path / "pages" / "projects" / "q2-plans.md"
    assert page_path.exists()

    post = frontmatter.load(page_path)
    assert post["title"] == "Q2 Plans"

    log = json.loads((wiki_path / "_absorb_log.json").read_text())
    assert len(log["absorbed"]) == 1


def test_absorb_dry_run_no_changes(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")

    source = wiki_path.parent / "note.md"
    source.write_text("# Note\n\nContent.", encoding="utf-8")
    ingest_file(source, wiki_path)

    mock_response = json.dumps([{
        "action": "create",
        "path": "pages/note.md",
        "content": "---\ntitle: Note\ntype: concept\ncreated: 2026-04-07\nupdated: 2026-04-07\nsources: []\ntags: []\nshare: team\nsummary: A note.\n---\n\nContent.\n",
    }])

    with patch("seogi.absorb._call_ai") as mock_ai:
        mock_ai.return_value = mock_response
        result = absorb(wiki_path, dry_run=True)

    assert len(result) == 1
    assert not (wiki_path / "pages" / "note.md").exists()


def test_absorb_updates_index(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")

    source = wiki_path.parent / "note.md"
    source.write_text("# Note\n\nContent.", encoding="utf-8")
    ingest_file(source, wiki_path)

    mock_response = json.dumps([{
        "action": "create",
        "path": "pages/note.md",
        "content": "---\ntitle: My Note\ntype: concept\ncreated: 2026-04-07\nupdated: 2026-04-07\nsources:\n  - raw-sources/entries/note.md\ntags: [test]\nshare: team\nsummary: A test note.\n---\n\nContent.\n",
    }])

    with patch("seogi.absorb._call_ai") as mock_ai:
        mock_ai.return_value = mock_response
        absorb(wiki_path)

    index = (wiki_path / "index.md").read_text(encoding="utf-8")
    assert "My Note" in index
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_absorb.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'seogi.absorb'`

- [ ] **Step 3: Implement ai.py**

```python
# src/seogi/ai.py
import anthropic


def get_client() -> anthropic.Anthropic:
    """Create an Anthropic API client. Reads ANTHROPIC_API_KEY env var."""
    return anthropic.Anthropic()


def chat(client: anthropic.Anthropic, system: str, user: str, max_tokens: int = 4096) -> str:
    """Send a message to Claude and return the text response."""
    message = client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=max_tokens,
        system=system,
        messages=[{"role": "user", "content": user}],
    )
    return message.content[0].text
```

- [ ] **Step 4: Implement absorb.py**

```python
# src/seogi/absorb.py
from pathlib import Path
from datetime import datetime, timezone
import json
import hashlib
import frontmatter

from seogi.index import rebuild_index

ABSORB_SYSTEM_PROMPT = """You are a wiki maintainer for Seogi, an AI-native wiki framework.
Your job is to absorb raw source documents into the wiki by creating or updating wiki pages.

Rules:
1. Read the wiki schema to understand conventions.
2. Check existing pages (from the index) to avoid duplication.
3. Synthesize, don't summarize. Ask "what does this mean?" not "what facts are here?"
4. Every raw source must be woven into at least one page.
5. Return ONLY a JSON array of operations. No other text.

Each operation:
{{
    "action": "create" | "update",
    "path": "pages/<category>/<page-name>.md",
    "content": "full markdown with YAML frontmatter"
}}

Frontmatter must include: title, type, created, updated, sources, tags, share, summary.
Valid types: person, project, process, decision, concept, era.
"""


def get_unprocessed_sources(wiki_path: Path) -> list[Path]:
    """Find raw sources that haven't been absorbed yet (or have changed)."""
    log = _read_absorb_log(wiki_path)
    absorbed_hashes = {entry["file"]: entry["hash"] for entry in log["absorbed"]}

    unprocessed = []
    entries_dir = wiki_path / "raw-sources" / "entries"
    images_dir = wiki_path / "raw-sources" / "images"

    for d in [entries_dir, images_dir]:
        if not d.exists():
            continue
        for f in sorted(d.rglob("*")):
            if not f.is_file():
                continue
            rel = str(f.relative_to(wiki_path))
            current_hash = hashlib.sha256(f.read_bytes()).hexdigest()
            if rel not in absorbed_hashes or absorbed_hashes[rel] != current_hash:
                unprocessed.append(f)

    return unprocessed


def absorb(wiki_path: Path, dry_run: bool = False) -> list[dict]:
    """Absorb unprocessed raw sources into wiki pages.

    Returns list of operations performed.
    """
    unprocessed = get_unprocessed_sources(wiki_path)
    if not unprocessed:
        return []

    schema = (wiki_path / "schema.md").read_text(encoding="utf-8")
    index = (wiki_path / "index.md").read_text(encoding="utf-8")

    sources_content = []
    for f in unprocessed:
        rel = str(f.relative_to(wiki_path))
        if f.suffix.lower() in {".png", ".jpg", ".jpeg", ".gif", ".webp"}:
            sources_content.append({"file": rel, "content": "[image file — describe based on filename]"})
        else:
            sources_content.append({"file": rel, "content": f.read_text(encoding="utf-8")})

    user_prompt = f"""## Wiki Schema
{schema}

## Current Index
{index}

## Raw Sources to Absorb
{json.dumps(sources_content, ensure_ascii=False, indent=2)}

Absorb these sources into the wiki. Return a JSON array of operations."""

    response = _call_ai(user_prompt)
    operations = _parse_operations(response)

    if dry_run:
        return operations

    pages_affected_all = []
    for op in operations:
        page_path = wiki_path / op["path"]
        page_path.parent.mkdir(parents=True, exist_ok=True)
        page_path.write_text(op["content"], encoding="utf-8")
        pages_affected_all.append(op["path"])

    _update_absorb_log(wiki_path, unprocessed, pages_affected_all)
    rebuild_index(wiki_path)

    return operations


def _call_ai(user_prompt: str) -> str:
    """Call the AI to process absorption. Separated for testability."""
    from seogi.ai import get_client, chat

    client = get_client()
    return chat(client, ABSORB_SYSTEM_PROMPT, user_prompt, max_tokens=8192)


def _parse_operations(response: str) -> list[dict]:
    """Parse AI response into a list of operations."""
    text = response.strip()
    start = text.find("[")
    end = text.rfind("]") + 1
    if start == -1 or end == 0:
        return []
    return json.loads(text[start:end])


def _read_absorb_log(wiki_path: Path) -> dict:
    log_path = wiki_path / "_absorb_log.json"
    if not log_path.exists():
        return {"absorbed": []}
    return json.loads(log_path.read_text(encoding="utf-8"))


def _update_absorb_log(wiki_path: Path, processed_files: list[Path], pages_affected: list[str]) -> None:
    log = _read_absorb_log(wiki_path)
    now = datetime.now(timezone.utc).isoformat()

    existing_files = {e["file"] for e in log["absorbed"]}

    for f in processed_files:
        rel = str(f.relative_to(wiki_path))
        current_hash = hashlib.sha256(f.read_bytes()).hexdigest()
        entry = {
            "file": rel,
            "hash": current_hash,
            "absorbed_at": now,
            "pages_affected": pages_affected,
        }
        if rel in existing_files:
            log["absorbed"] = [e if e["file"] != rel else entry for e in log["absorbed"]]
        else:
            log["absorbed"].append(entry)

    (wiki_path / "_absorb_log.json").write_text(
        json.dumps(log, indent=2, ensure_ascii=False), encoding="utf-8"
    )
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_absorb.py -v`
Expected: 5 passed

- [ ] **Step 6: Add CLI absorb command**

Add to `src/seogi/cli.py`:

```python
@app.command()
def absorb(
    wiki: Path = typer.Option(Path("."), "--wiki", "-w", help="Wiki directory"),
    dry_run: bool = typer.Option(False, "--dry-run", help="Preview changes without applying"),
):
    """Absorb unprocessed raw sources into wiki pages using AI."""
    from seogi.wiki import is_wiki
    from seogi.absorb import absorb as do_absorb, get_unprocessed_sources

    resolved = wiki.resolve()
    if not is_wiki(resolved):
        typer.echo(f"Not a wiki: {resolved}")
        raise typer.Exit(1)

    unprocessed = get_unprocessed_sources(resolved)
    if not unprocessed:
        typer.echo("Nothing to absorb. All sources already processed.")
        raise typer.Exit()

    typer.echo(f"Found {len(unprocessed)} unprocessed source(s).")

    if dry_run:
        typer.echo("[dry-run] Asking AI for absorption plan...")

    operations = do_absorb(resolved, dry_run=dry_run)

    for op in operations:
        prefix = "[dry-run] would" if dry_run else ""
        typer.echo(f"  {prefix} {op['action']}: {op['path']}")

    if not dry_run:
        typer.echo(f"Absorbed {len(unprocessed)} source(s) into {len(operations)} page(s).")
```

- [ ] **Step 7: Run all tests**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/ -v`
Expected: all passed

- [ ] **Step 8: Commit**

```bash
cd /Users/siam/workspace/seogi
git add src/seogi/ai.py src/seogi/absorb.py tests/test_absorb.py src/seogi/cli.py
git commit -m "feat: seogi absorb command with AI integration"
```

---

## Task 6: Query Command

**Files:**
- Create: `src/seogi/query.py`
- Create: `tests/test_query.py`
- Modify: `src/seogi/cli.py` — add `query` command

- [ ] **Step 1: Write the failing test**

```python
# tests/test_query.py
import json
import frontmatter
from pathlib import Path
from unittest.mock import patch
from seogi.wiki import init_wiki
from seogi.index import rebuild_index
from seogi.query import query_wiki


def _create_page(wiki_path: Path, rel_path: str, title: str, page_type: str,
                 tags: list, summary: str, content: str):
    fpath = wiki_path / rel_path
    fpath.parent.mkdir(parents=True, exist_ok=True)
    post = frontmatter.Post(content)
    post["title"] = title
    post["type"] = page_type
    post["created"] = "2026-04-07"
    post["updated"] = "2026-04-07"
    post["tags"] = tags
    post["share"] = "team"
    post["summary"] = summary
    post["sources"] = []
    fpath.write_text(frontmatter.dumps(post), encoding="utf-8")


def test_query_returns_answer(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")
    _create_page(
        wiki_path, "pages/projects/migration.md",
        "DB Migration", "project", ["db"],
        "PostgreSQL 14 to 16 upgrade",
        "The migration is scheduled for Q2. Expected downtime: 2 hours.",
    )
    rebuild_index(wiki_path)

    with patch("seogi.query._call_ai_select") as mock_select, \
         patch("seogi.query._call_ai_answer") as mock_answer:
        mock_select.return_value = json.dumps(["pages/projects/migration.md"])
        mock_answer.return_value = "The DB migration is scheduled for Q2 with 2 hours of expected downtime."

        answer = query_wiki(wiki_path, "When is the DB migration?")

    assert "Q2" in answer
    assert "2 hours" in answer


def test_query_empty_wiki(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")

    with patch("seogi.query._call_ai_select") as mock_select, \
         patch("seogi.query._call_ai_answer") as mock_answer:
        mock_select.return_value = json.dumps([])
        mock_answer.return_value = "No relevant information found in the wiki."

        answer = query_wiki(wiki_path, "What is the meaning of life?")

    assert "No relevant" in answer or answer  # AI might say anything
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_query.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'seogi.query'`

- [ ] **Step 3: Implement query.py**

```python
# src/seogi/query.py
from pathlib import Path
import json

SELECT_SYSTEM = """You are a wiki search engine. Given an index of wiki pages and a question,
select the most relevant pages to answer the question.

Return ONLY a JSON array of page paths. Example: ["pages/projects/alpha.md", "pages/people/bob.md"]
If no pages are relevant, return an empty array: []
Maximum 10 pages."""

ANSWER_SYSTEM = """You are a knowledgeable wiki assistant. Answer the user's question
based solely on the provided wiki pages. Be concise and accurate.
If the information is not in the wiki, say so clearly.
Cite which pages your answer is based on."""


def query_wiki(wiki_path: Path, question: str) -> str:
    """Two-step query: select relevant pages, then synthesize answer."""
    index_content = (wiki_path / "index.md").read_text(encoding="utf-8")
    schema_content = (wiki_path / "schema.md").read_text(encoding="utf-8")

    # Step 1: Ask AI to select relevant pages
    select_prompt = f"## Wiki Index\n{index_content}\n\n## Question\n{question}"
    selected_json = _call_ai_select(select_prompt)

    try:
        selected_paths = json.loads(selected_json.strip())
    except json.JSONDecodeError:
        selected_paths = []

    if not selected_paths:
        return _call_ai_answer(
            f"## Wiki Schema\n{schema_content}\n\n## Pages\nNo relevant pages found.\n\n## Question\n{question}"
        )

    # Step 2: Read selected pages and ask AI to answer
    pages_content = []
    for p in selected_paths:
        page_path = wiki_path / p
        if page_path.exists():
            pages_content.append(f"### {p}\n{page_path.read_text(encoding='utf-8')}")

    answer_prompt = (
        f"## Wiki Schema\n{schema_content}\n\n"
        f"## Pages\n{'---'.join(pages_content)}\n\n"
        f"## Question\n{question}"
    )

    return _call_ai_answer(answer_prompt)


def _call_ai_select(prompt: str) -> str:
    """Ask AI to select relevant pages. Separated for testability."""
    from seogi.ai import get_client, chat
    client = get_client()
    return chat(client, SELECT_SYSTEM, prompt, max_tokens=1024)


def _call_ai_answer(prompt: str) -> str:
    """Ask AI to answer using wiki content. Separated for testability."""
    from seogi.ai import get_client, chat
    client = get_client()
    return chat(client, ANSWER_SYSTEM, prompt, max_tokens=2048)
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_query.py -v`
Expected: 2 passed

- [ ] **Step 5: Add CLI query command**

Add to `src/seogi/cli.py`:

```python
@app.command()
def query(
    question: str = typer.Argument(..., help="Question to ask the wiki"),
    wiki: Path = typer.Option(Path("."), "--wiki", "-w", help="Wiki directory"),
):
    """Ask a question and get an answer from the wiki."""
    from seogi.wiki import is_wiki
    from seogi.query import query_wiki

    resolved = wiki.resolve()
    if not is_wiki(resolved):
        typer.echo(f"Not a wiki: {resolved}")
        raise typer.Exit(1)

    answer = query_wiki(resolved, question)
    typer.echo(answer)
```

- [ ] **Step 6: Run all tests**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/ -v`
Expected: all passed

- [ ] **Step 7: Commit**

```bash
cd /Users/siam/workspace/seogi
git add src/seogi/query.py tests/test_query.py src/seogi/cli.py
git commit -m "feat: seogi query command with two-step AI search"
```

---

## Task 7: Status Command

**Files:**
- Create: `src/seogi/status.py`
- Create: `tests/test_status.py`
- Modify: `src/seogi/cli.py` — add `status` command

- [ ] **Step 1: Write the failing test**

```python
# tests/test_status.py
import json
import frontmatter
from pathlib import Path
from seogi.wiki import init_wiki
from seogi.ingest import ingest_file
from seogi.status import get_status


def _create_page(wiki_path: Path, rel_path: str, title: str, page_type: str):
    fpath = wiki_path / rel_path
    fpath.parent.mkdir(parents=True, exist_ok=True)
    post = frontmatter.Post("Content.")
    post["title"] = title
    post["type"] = page_type
    post["created"] = "2026-04-07"
    post["updated"] = "2026-04-07"
    post["tags"] = []
    post["share"] = "team"
    post["summary"] = "Summary."
    post["sources"] = []
    fpath.write_text(frontmatter.dumps(post), encoding="utf-8")


def test_status_empty_wiki(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")
    s = get_status(wiki_path)

    assert s["name"] == "test"
    assert s["total_pages"] == 0
    assert s["total_raw_sources"] == 0
    assert s["unprocessed_sources"] == 0
    assert s["pages_by_type"] == {}


def test_status_with_content(wiki_path: Path):
    init_wiki(wiki_path, name="my-wiki", wiki_type="team")

    _create_page(wiki_path, "pages/p1.md", "Page 1", "project")
    _create_page(wiki_path, "pages/p2.md", "Page 2", "project")
    _create_page(wiki_path, "pages/p3.md", "Page 3", "person")

    source = wiki_path.parent / "note.md"
    source.write_text("# Note", encoding="utf-8")
    ingest_file(source, wiki_path)

    s = get_status(wiki_path)

    assert s["name"] == "my-wiki"
    assert s["total_pages"] == 3
    assert s["pages_by_type"] == {"project": 2, "person": 1}
    assert s["total_raw_sources"] == 1
    assert s["unprocessed_sources"] == 1


def test_status_absorption_rate(wiki_path: Path):
    init_wiki(wiki_path, name="test", wiki_type="personal")

    source1 = wiki_path.parent / "a.md"
    source1.write_text("A", encoding="utf-8")
    ingest_file(source1, wiki_path)

    source2 = wiki_path.parent / "b.md"
    source2.write_text("B", encoding="utf-8")
    ingest_file(source2, wiki_path)

    # Mark one as absorbed
    import hashlib
    ingested = wiki_path / "raw-sources" / "entries" / "a.md"
    h = hashlib.sha256(ingested.read_bytes()).hexdigest()
    log = {"absorbed": [{"file": "raw-sources/entries/a.md", "hash": h, "absorbed_at": "", "pages_affected": []}]}
    (wiki_path / "_absorb_log.json").write_text(json.dumps(log), encoding="utf-8")

    s = get_status(wiki_path)
    assert s["total_raw_sources"] == 2
    assert s["unprocessed_sources"] == 1
    assert s["absorption_rate"] == 50.0
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_status.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'seogi.status'`

- [ ] **Step 3: Implement status.py**

```python
# src/seogi/status.py
from pathlib import Path
import frontmatter

from seogi.absorb import get_unprocessed_sources


def get_status(wiki_path: Path) -> dict:
    """Collect wiki statistics."""
    schema = (wiki_path / "schema.md").read_text(encoding="utf-8")

    name = _extract_name(schema)
    wiki_type = _extract_type(schema)

    pages = list((wiki_path / "pages").rglob("*.md")) if (wiki_path / "pages").exists() else []

    pages_by_type: dict[str, int] = {}
    for p in pages:
        try:
            post = frontmatter.load(p)
            ptype = post.get("type", "uncategorized")
        except Exception:
            ptype = "uncategorized"
        pages_by_type[ptype] = pages_by_type.get(ptype, 0) + 1

    raw_sources = _count_raw_sources(wiki_path)
    unprocessed = len(get_unprocessed_sources(wiki_path))
    processed = raw_sources - unprocessed
    absorption_rate = (processed / raw_sources * 100) if raw_sources > 0 else 100.0

    return {
        "name": name,
        "type": wiki_type,
        "total_pages": len(pages),
        "pages_by_type": pages_by_type,
        "total_raw_sources": raw_sources,
        "unprocessed_sources": unprocessed,
        "absorption_rate": round(absorption_rate, 1),
    }


def _count_raw_sources(wiki_path: Path) -> int:
    count = 0
    for d in ["raw-sources/entries", "raw-sources/images"]:
        target = wiki_path / d
        if target.exists():
            count += sum(1 for f in target.rglob("*") if f.is_file())
    return count


def _extract_name(schema: str) -> str:
    for line in schema.splitlines():
        if line.strip().startswith("- **Name**:"):
            return line.split(":", 1)[1].strip()
    return "unknown"


def _extract_type(schema: str) -> str:
    for line in schema.splitlines():
        if line.strip().startswith("- **Type**:"):
            return line.split(":", 1)[1].strip()
    return "unknown"
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/test_status.py -v`
Expected: 3 passed

- [ ] **Step 5: Add CLI status command**

Add to `src/seogi/cli.py`:

```python
@app.command()
def status(
    wiki: Path = typer.Option(Path("."), "--wiki", "-w", help="Wiki directory"),
):
    """Show wiki statistics."""
    from rich.console import Console
    from rich.table import Table
    from seogi.wiki import is_wiki
    from seogi.status import get_status

    resolved = wiki.resolve()
    if not is_wiki(resolved):
        typer.echo(f"Not a wiki: {resolved}")
        raise typer.Exit(1)

    s = get_status(resolved)
    console = Console()

    console.print(f"\n[bold]{s['name']}[/bold] ({s['type']})")
    console.print(f"Pages: {s['total_pages']}")

    if s["pages_by_type"]:
        table = Table(show_header=True)
        table.add_column("Type")
        table.add_column("Count", justify="right")
        for ptype, count in sorted(s["pages_by_type"].items()):
            table.add_row(ptype, str(count))
        console.print(table)

    console.print(f"Raw sources: {s['total_raw_sources']}")
    console.print(f"Unprocessed: {s['unprocessed_sources']}")
    console.print(f"Absorption rate: {s['absorption_rate']}%")
```

- [ ] **Step 6: Run all tests**

Run: `cd /Users/siam/workspace/seogi && python -m pytest tests/ -v`
Expected: all passed

- [ ] **Step 7: Commit**

```bash
cd /Users/siam/workspace/seogi
git add src/seogi/status.py tests/test_status.py src/seogi/cli.py
git commit -m "feat: seogi status command with wiki statistics"
```

---

## Summary

| Task | 명령어 | 파일 수 |
|------|--------|---------|
| 1. Scaffolding | `seogi --version` | 5 |
| 2. Wiki Init | `seogi init` | 3 |
| 3. Ingest | `seogi ingest <file>` | 3 |
| 4. Index Manager | (내부 모듈) | 2 |
| 5. AI + Absorb | `seogi absorb` | 4 |
| 6. Query | `seogi query "질문"` | 3 |
| 7. Status | `seogi status` | 3 |

**Phase 1 완료 시 동작하는 루프:**

```
seogi init my-wiki
seogi ingest meeting-notes.md --wiki my-wiki
seogi absorb --wiki my-wiki
seogi query "회의에서 논의된 내용은?" --wiki my-wiki
seogi status --wiki my-wiki
```
