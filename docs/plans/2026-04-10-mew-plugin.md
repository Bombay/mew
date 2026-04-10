# Mew Plugin — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Claude Code 플러그인으로 Mew 위키를 생성·관리할 수 있게 한다.

**Architecture:** Claude Code 플러그인 (TypeScript). 스킬(SKILL.md) + 훅(hooks.json + mjs 스크립트) + 템플릿(위키 구조). 스킬은 마크다운, 훅 스크립트는 최소한의 Node.js.

**Tech Stack:** TypeScript/Node.js, Claude Code Plugin API

---

## File Structure

```
mew/
├── .claude-plugin/
│   └── plugin.json                    # 플러그인 매니페스트
├── skills/
│   ├── setup/SKILL.md                 # 위키 생성/참여
│   ├── ingest/SKILL.md                # 원본 수집
│   ├── absorb/
│   │   ├── SKILL.md                   # 흡수 메인
│   │   └── absorb-guide.md           # 흡수 상세 가이드
│   ├── query/SKILL.md                 # 질문 + 결과 기록
│   ├── lint/SKILL.md                  # 검수
│   ├── sync/SKILL.md                  # 동기화
│   └── status/SKILL.md               # 통계
├── hooks/
│   └── hooks.json                     # 훅 등록
├── scripts/
│   ├── session-start.mjs              # SessionStart 훅 스크립트
│   └── validate-page.mjs             # FileChanged 훅 스크립트
├── templates/                         # 위키 구조 원본
│   ├── CLAUDE.md                      # 기본 커스텀 규칙 템플릿
│   ├── index.md
│   ├── log.md
│   ├── _state/
│   │   ├── backlinks.json
│   │   └── absorb-log.json
│   ├── .gitattributes
│   └── .gitignore
├── SPEC.md                            # 스펙 (이미 존재)
├── package.json                       # npm 패키지
├── README.md                          # 사용법
└── LICENSE
```

---

## Task 1: Plugin Scaffolding

**Files:**
- Create: `.claude-plugin/plugin.json`
- Create: `package.json`
- Create: `README.md`
- Create: `LICENSE`

- [ ] **Step 1: Create plugin.json**

```json
{
  "name": "mew",
  "version": "0.1.0",
  "description": "AI-Native Knowledge Wiki — 작은 지식 조각이 쌓여 거대한 산호초가 된다",
  "author": "siam",
  "license": "MIT",
  "skills": "./skills/",
  "hooks": "./hooks/hooks.json"
}
```

- [ ] **Step 2: Create package.json**

```json
{
  "name": "mew-wiki",
  "version": "0.1.0",
  "description": "AI-Native Knowledge Wiki plugin for Claude Code",
  "license": "MIT",
  "files": [
    ".claude-plugin/",
    "skills/",
    "hooks/",
    "scripts/",
    "templates/"
  ]
}
```

- [ ] **Step 3: Create README.md**

간단한 설치/사용법 안내.

- [ ] **Step 4: Create LICENSE (MIT)**

- [ ] **Step 5: Commit**

```bash
git add .claude-plugin/ package.json README.md LICENSE
git commit -m "feat: plugin scaffolding"
```

---

## Task 2: Templates (위키 구조)

**Files:**
- Create: `templates/CLAUDE.md`
- Create: `templates/index.md`
- Create: `templates/log.md`
- Create: `templates/_state/backlinks.json`
- Create: `templates/_state/absorb-log.json`
- Create: `templates/.gitattributes`
- Create: `templates/.gitignore`

- [ ] **Step 1: Create templates/CLAUDE.md**

기본 커스텀 규칙 템플릿. setup 스킬이 위키 이름 등을 채워넣음.

```markdown
# Mew Wiki: {{WIKI_NAME}}

이 위키는 Mew 플러그인으로 관리됩니다.
아래는 이 위키만의 커스텀 규칙입니다. 필요에 따라 수정하세요.

## 커스텀 규칙
- 언어: (제한 없음)
- 추가 페이지 타입: (필요 시 추가)
- 톤: (제한 없음)
```

- [ ] **Step 2: Create templates/index.md**

```markdown
# Index

No pages yet.
```

- [ ] **Step 3: Create templates/log.md**

```markdown
# Log

<!-- 시간순 변경 기록. 최신이 위에. -->
```

- [ ] **Step 4: Create templates/_state/backlinks.json**

```json
{}
```

- [ ] **Step 5: Create templates/_state/absorb-log.json**

```json
{
  "absorbed": []
}
```

- [ ] **Step 6: Create templates/.gitattributes**

```
raw/**/*.png filter=lfs diff=lfs merge=lfs -text
raw/**/*.jpg filter=lfs diff=lfs merge=lfs -text
raw/**/*.jpeg filter=lfs diff=lfs merge=lfs -text
raw/**/*.gif filter=lfs diff=lfs merge=lfs -text
raw/**/*.webp filter=lfs diff=lfs merge=lfs -text
raw/**/*.svg filter=lfs diff=lfs merge=lfs -text
raw/**/*.pdf filter=lfs diff=lfs merge=lfs -text
```

- [ ] **Step 7: Create templates/.gitignore**

```
tmp/
.DS_Store
*.swp
```

- [ ] **Step 8: Commit**

```bash
git add templates/
git commit -m "feat: wiki templates"
```

---

## Task 3: Setup Skill

**Files:**
- Create: `skills/setup/SKILL.md`

- [ ] **Step 1: Write setup skill**

```yaml
---
name: mew:setup
description: Mew 위키를 생성하거나 기존 위키에 참여. "위키 만들어줘", "위키 설정", "mew setup" 시 사용.
disable-model-invocation: true
allowed-tools: Bash(git *) Bash(glab *) Bash(mkdir *) Bash(cp *) Write Read
---
```

스킬 본문에 포함할 내용:
- create/join 분기
- create: 폴더 생성, 템플릿 복사, git init, (선택) glab으로 GitLab push
- join: git clone, 구조 검증
- 공통: ~/.claude/CLAUDE.md에 @import 추가, settings.json에 CORAL_WIKI_PATH 설정
- 다양한 시나리오 커버 (새 위키, 기존 참여, 로컬 위키 연결)

- [ ] **Step 2: Commit**

```bash
git add skills/setup/
git commit -m "feat: /mew:setup skill"
```

---

## Task 4: Ingest Skill

**Files:**
- Create: `skills/ingest/SKILL.md`

- [ ] **Step 1: Write ingest skill**

```yaml
---
name: mew:ingest
description: 파일을 위키에 수집. "위키에 넣어줘", "수집", "ingest" 시 사용.
allowed-tools: Write Read Bash(cp *) Bash(mkdir *)
---
```

본문:
- 대상 파일/내용 확인
- raw/ 에 정보 단위로 저장 (이미지 포함 시 폴더 생성)
- 텍스트 파일에 frontmatter 추가 (source, title, ingested_at)
- 수집 완료 후 absorb 제안

- [ ] **Step 2: Commit**

```bash
git add skills/ingest/
git commit -m "feat: /mew:ingest skill"
```

---

## Task 5: Absorb Skill

**Files:**
- Create: `skills/absorb/SKILL.md`
- Create: `skills/absorb/absorb-guide.md`

- [ ] **Step 1: Write absorb skill**

```yaml
---
name: mew:absorb
description: 미처리 원본을 위키에 흡수. "흡수", "absorb", "위키 업데이트" 시 사용.
allowed-tools: Write Read Edit Glob Grep
---
```

본문:
- absorb-log.json 읽어 미처리 원본 파악
- 각 원본을 읽고 "이게 무슨 의미인가?" 판단
- index.md에서 기존 관련 페이지 검색
- 기존 페이지 갱신 + 새 페이지 생성 (하나의 소스 → 여러 페이지)
- 페이지 간 크로스레퍼런스 마크다운 링크 생성
- index.md, log.md, backlinks.json, absorb-log.json 갱신
- frontmatter 규칙 엄격 준수

- [ ] **Step 2: Write absorb-guide.md (supporting file)**

흡수 판단 기준 상세:
- 새 페이지 생성 vs 기존 페이지 갱신 기준
- 페이지 타입별 구조 가이드
- 크로스레퍼런스 생성 규칙
- frontmatter 작성 규칙 상세

- [ ] **Step 3: Commit**

```bash
git add skills/absorb/
git commit -m "feat: /mew:absorb skill"
```

---

## Task 6: Query Skill

**Files:**
- Create: `skills/query/SKILL.md`

- [ ] **Step 1: Write query skill**

```yaml
---
name: mew:query
description: 위키에서 질문에 답변. "위키에서 찾아줘", "현황 알려줘", "query" 시 사용.
allowed-tools: Read Glob Grep Write Edit
---
```

본문:
- index.md 읽어 관련 페이지 파악
- 관련 페이지 읽고 답변 작성
- 답변이 유의미하면 위키에 기록할지 판단
  - 새 종합/분석 → 새 페이지 생성
  - 기존 보완 → 기존 페이지 갱신
  - 단순 조회 → 기록 불필요
- 기록 시 index.md, log.md 갱신

- [ ] **Step 2: Commit**

```bash
git add skills/query/
git commit -m "feat: /mew:query skill"
```

---

## Task 7: Lint Skill

**Files:**
- Create: `skills/lint/SKILL.md`

- [ ] **Step 1: Write lint skill**

```yaml
---
name: mew:lint
description: 위키 건강 검진. "위키 정리", "검수", "lint" 시 사용.
allowed-tools: Read Glob Grep Write Edit
---
```

본문 — 5가지 검사:
1. 모순: 같은 주제에 대해 다른 주장을 하는 페이지
2. Stale: 오래 갱신되지 않은 페이지 (updated 타임스탬프 기준)
3. 고아 페이지: 어디에서도 참조되지 않는 페이지 (backlinks.json)
4. 누락 크로스레퍼런스: 관련성 높은데 서로 링크가 없는 페이지
5. 데이터 갭: 여러 페이지에서 언급되지만 전용 페이지가 없는 엔티티

결과 리포트 출력 후 사용자 선택에 따라 수정.

- [ ] **Step 2: Commit**

```bash
git add skills/lint/
git commit -m "feat: /mew:lint skill"
```

---

## Task 8: Sync + Status Skills

**Files:**
- Create: `skills/sync/SKILL.md`
- Create: `skills/status/SKILL.md`

- [ ] **Step 1: Write sync skill**

```yaml
---
name: mew:sync
description: 위키 동기화. "위키 동기화", "sync", "push" 시 사용.
disable-model-invocation: true
allowed-tools: Bash(git *)
---
```

본문: git pull → 충돌 확인 → git add + commit → git push

- [ ] **Step 2: Write status skill**

```yaml
---
name: mew:status
description: 위키 통계. "위키 상태", "status" 시 사용.
allowed-tools: Read Glob Bash(wc *) Bash(find *)
---
```

본문: 페이지 수, 타입별 분포, 미처리 원본 수, 마지막 흡수 일시, 최근 변경 페이지

- [ ] **Step 3: Commit**

```bash
git add skills/sync/ skills/status/
git commit -m "feat: /mew:sync and /mew:status skills"
```

---

## Task 9: Hooks

**Files:**
- Create: `hooks/hooks.json`
- Create: `scripts/session-start.mjs`
- Create: `scripts/validate-page.mjs`

- [ ] **Step 1: Write hooks.json**

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "*",
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PLUGIN_ROOT}/scripts/session-start.mjs\"",
            "timeout": 5
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write",
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PLUGIN_ROOT}/scripts/validate-page.mjs\"",
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

- [ ] **Step 2: Write session-start.mjs**

위키 경로(`$CORAL_WIKI_PATH`) 확인 → index.md에서 페이지 수 카운트 → absorb-log에서 미처리 수 카운트 → 한 줄 요약 출력 (<500자).

위키가 설정되지 않았으면 조용히 종료 (exit 0, 출력 없음).

- [ ] **Step 3: Write validate-page.mjs**

Write 도구의 대상 경로가 wiki/ 아래인지 확인 → 맞으면 파일 내용에서 frontmatter 파싱 → 필수 필드 (title, type, created, updated, summary) 누락 시 경고 메시지 출력.

wiki/ 밖이면 조용히 통과.

- [ ] **Step 4: Commit**

```bash
git add hooks/ scripts/
git commit -m "feat: SessionStart and PostToolUse hooks"
```

---

## Task 10: Integration Test

- [ ] **Step 1: 플러그인 로컬 설치 테스트**

```bash
cd /Users/siam/workspace/mew
claude plugin add ./
```

- [ ] **Step 2: /mew:setup 테스트**

```
/mew:setup
→ create → test-wiki → ~/mew/test-wiki/
→ 파일 구조 확인
→ @import 설정 확인
```

- [ ] **Step 3: /mew:ingest 테스트**

```
테스트 파일 준비 → "이 파일 위키에 넣어줘"
→ raw/ 에 저장 확인
```

- [ ] **Step 4: /mew:absorb 테스트**

```
"위키 흡수해줘"
→ wiki/ 에 페이지 생성 확인
→ index.md 갱신 확인
→ log.md 갱신 확인
```

- [ ] **Step 5: /mew:query 테스트**

```
"방금 넣은 내용 알려줘"
→ 답변 확인
→ 위키에 기록 제안 확인
```

- [ ] **Step 6: /mew:lint 테스트**

```
"위키 정리해줘"
→ 검수 리포트 확인
```

- [ ] **Step 7: SessionStart 훅 테스트**

```
새 세션 시작
→ "[Mew] ~/mew/test-wiki | N pages | N unprocessed" 메시지 확인
```

- [ ] **Step 8: 정리 + 최종 커밋**

```bash
git add -A
git commit -m "feat: mew plugin v0.1.0"
```

---

## Summary

| Task | 산출물 | 핵심 |
|------|--------|------|
| 1 | plugin.json, package.json | 플러그인 뼈대 |
| 2 | templates/ | 위키 구조 원본 |
| 3 | /mew:setup | 위키 생성/참여 UX |
| 4 | /mew:ingest | 원본 수집 |
| 5 | /mew:absorb | 흡수 (핵심) |
| 6 | /mew:query | 질문 + 결과 기록 |
| 7 | /mew:lint | 검수 5가지 |
| 8 | /mew:sync, /mew:status | 동기화, 통계 |
| 9 | hooks + scripts | SessionStart, 페이지 검수 |
| 10 | 통합 테스트 | 전체 흐름 검증 |
