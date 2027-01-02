import importlib.util
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess

import pytest

spec = importlib.util.spec_from_file_location(
    "release_pilot", Path(__file__).resolve().parents[2] / "scripts/release_pilot.py"
)
pilot = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pilot)


def test_next_version_skips_versions_on_either_registry(monkeypatch):
    def registry(registry_url, version=None):
        return {} if (registry_url, version) in {
            (pilot.PYPI, "1.2.4"), (pilot.TESTPYPI, "1.2.5")
        } else None

    monkeypatch.setattr(pilot, "registry_json", registry)
    assert pilot.next_version("1.2.3") == "1.2.6"
    with pytest.raises(ValueError):
        pilot.next_version("1.2.3rc1")


def test_version_bump_updates_all_declarations_without_changing_dependencies(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / "backend/app").mkdir(parents=True)
    (tmp_path / "frontend").mkdir()
    (tmp_path / "backend/app/__init__.py").write_text('__version__ = "1.2.3"\n')
    (tmp_path / "frontend/package.json").write_text(
        '{\n  "name": "example",\n  "version": "1.2.3",\n  "dependencies": {"x": "1.2.3"}\n}\n'
    )
    (tmp_path / "frontend/package-lock.json").write_text(
        '{\n  "name": "example",\n  "version": "1.2.3",\n  "packages": {\n'
        '    "": {\n      "name": "example",\n      "version": "1.2.3",\n'
        '      "dependencies": {"x": "1.2.3"}\n    }\n  }\n}\n'
    )
    pilot.update_versions("1.2.3", "1.2.4")
    package = json.loads((tmp_path / "frontend/package.json").read_text())
    lock = json.loads((tmp_path / "frontend/package-lock.json").read_text())
    assert (tmp_path / "backend/app/__init__.py").read_text() == '__version__ = "1.2.4"\n'
    assert package["version"] == lock["version"] == lock["packages"][""]["version"] == "1.2.4"
    assert package["dependencies"]["x"] == lock["packages"][""]["dependencies"]["x"] == "1.2.3"


def test_version_bump_rejects_mismatch_without_writing(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / "backend/app").mkdir(parents=True)
    (tmp_path / "frontend").mkdir()
    source = tmp_path / "backend/app/__init__.py"
    source.write_text('__version__ = "1.2.3"\n')
    (tmp_path / "frontend/package.json").write_text('{"version": "1.2.3"}')
    (tmp_path / "frontend/package-lock.json").write_text(
        '{"version": "1.2.2", "packages": {"": {"version": "1.2.3"}}}'
    )
    with pytest.raises(ValueError, match="do not match"):
        pilot.update_versions("1.2.3", "1.2.4")
    assert source.read_text() == '__version__ = "1.2.3"\n'


def test_proposal_plan_skips_unchanged_and_existing_release_pr(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / "backend/app").mkdir(parents=True)
    (tmp_path / "backend/app/__init__.py").write_text('__version__ = "1.2.3"\n')
    monkeypatch.setattr(pilot, "registry_json", lambda _registry: {"info": {"version": "1.2.3"}})
    changed = ""
    monkeypatch.setattr(pilot, "git", lambda *args: changed if args[0] == "diff" else "a" * 40)
    monkeypatch.setattr(subprocess, "run", lambda *_args, **_kwargs: None)
    monkeypatch.setattr(subprocess, "check_output", lambda *_args, **_kwargs: json.dumps([
        {"headRefName": "automation/release-v1.2.4"}
    ]))
    assert pilot.proposal_plan() is None
    changed = "backend/app/main.py"
    assert pilot.proposal_plan() is None
    monkeypatch.setattr(subprocess, "check_output", lambda *_args, **_kwargs: "[]")
    monkeypatch.setattr(pilot, "next_version", lambda _version: "1.2.4")
    assert pilot.proposal_plan() == ("1.2.3", "1.2.4", "a" * 40)


def test_proposal_refuses_existing_branch_before_edits(monkeypatch):
    monkeypatch.setattr(pilot, "check_unused", lambda _version: None)
    monkeypatch.setattr(pilot, "next_version", lambda _version: "1.2.4")
    monkeypatch.setattr(pilot, "git", lambda *_args: "existing-branch")
    with pytest.raises(ValueError, match="already exists"):
        pilot.create_proposal("1.2.3", "1.2.4", "a" * 40)


def test_create_proposal_pushes_exact_version_commit_and_preserves_template(tmp_path, monkeypatch):
    repo = tmp_path / "work"
    remote = tmp_path / "remote.git"
    repo.mkdir()
    root = Path(__file__).resolve().parents[2]
    for name in ("backend/app/__init__.py", "frontend/package.json",
                 "frontend/package-lock.json", ".github/PULL_REQUEST_TEMPLATE.md"):
        target = repo / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(root / name, target)
    monkeypatch.chdir(repo)
    subprocess.run(["git", "init", "--bare", str(remote)], check=True, capture_output=True)
    subprocess.run(["git", "init", "-b", "main"], check=True, capture_output=True)
    subprocess.run(["git", "config", "user.name", "test"], check=True)
    subprocess.run(["git", "config", "user.email", "test@example.invalid"], check=True)
    subprocess.run(["git", "add", "."], check=True)
    subprocess.run(["git", "commit", "-m", "baseline"], check=True, capture_output=True)
    subprocess.run(["git", "remote", "add", "origin", str(remote)], check=True)
    subprocess.run(["git", "push", "-u", "origin", "main"], check=True, capture_output=True)
    sha = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    old = json.loads((repo / "frontend/package.json").read_text())["version"]
    major, minor, patch = map(int, old.split("."))
    new = f"{major}.{minor}.{patch + 1}"
    monkeypatch.setenv("GITHUB_SHA", sha)
    monkeypatch.setattr(pilot, "check_unused", lambda _version: None)
    monkeypatch.setattr(pilot, "next_version", lambda _version: new)
    original_run = subprocess.run
    captured = {}

    def run(args, **kwargs):
        if args[:3] == ["gh", "pr", "create"]:
            captured["args"] = args
            captured["body"] = Path(args[args.index("--body-file") + 1]).read_text()
            return subprocess.CompletedProcess(args, 0)
        return original_run(args, **kwargs)

    monkeypatch.setattr(subprocess, "run", run)
    pilot.create_proposal(old, new, sha)
    branch = f"refs/remotes/origin/automation/release-v{new}"
    assert captured["args"][captured["args"].index("--head") + 1] == f"automation/release-v{new}"
    assert (root / ".github/PULL_REQUEST_TEMPLATE.md").read_text() in captured["body"]
    changed = subprocess.check_output(
        ["git", "diff", "--name-only", sha, branch],
        text=True,
    ).splitlines()
    assert changed == ["backend/app/__init__.py", "frontend/package-lock.json", "frontend/package.json"]
    lock = json.loads(subprocess.check_output(
        ["git", "show", f"{branch}:frontend/package-lock.json"],
        text=True,
    ))
    assert lock["version"] == lock["packages"][""]["version"] == new


def test_candidate_rejects_mismatched_hash(tmp_path, monkeypatch):
    (tmp_path / "kvlens-1.0.0.whl").write_bytes(b"wheel")
    (tmp_path / "kvlens-1.0.0.tar.gz").write_bytes(b"sdist")
    monkeypatch.setattr(pilot, "registry_json", lambda *_: {
        "urls": [
            {"filename": name, "digests": {"sha256": "wrong"}}
            for name in ("kvlens-1.0.0.whl", "kvlens-1.0.0.tar.gz")
        ]
    })
    with pytest.raises(ValueError, match="digest differs"):
        pilot.verify_candidate("1.0.0", tmp_path)


def test_candidate_installs_only_downloaded_verified_wheel(tmp_path, monkeypatch):
    dist = tmp_path / "dist"
    dist.mkdir()
    files = {"kvlens-1.0.0.whl": b"wheel", "kvlens-1.0.0.tar.gz": b"sdist"}
    for name, contents in files.items():
        (dist / name).write_bytes(contents)
    monkeypatch.setattr(pilot, "registry_json", lambda *_: {
        "urls": [
            {"filename": name, "digests": {"sha256": hashlib.sha256(contents).hexdigest()},
             "url": "https://example.invalid/" + name}
            for name, contents in files.items()
        ]
    })
    monkeypatch.setattr(pilot, "urlopen", lambda *_args, **_kwargs: io.BytesIO(b"wheel"))
    pilot.verify_candidate("1.0.0", dist)
    assert (tmp_path / "testpypi-download" / "kvlens-1.0.0.whl").read_bytes() == b"wheel"
    monkeypatch.setattr(pilot, "urlopen", lambda *_args, **_kwargs: io.BytesIO(b"other"))
    with pytest.raises(ValueError, match="Downloaded .* wheel differs"):
        pilot.verify_candidate("1.0.0", dist)


def test_environment_must_require_owner_review_without_bypass(monkeypatch):
    monkeypatch.setenv("GITHUB_REPOSITORY", "owner/repo")
    environment = {"can_admins_bypass": False, "protection_rules": [{
        "type": "required_reviewers", "prevent_self_review": False,
        "reviewers": [{"type": "User", "reviewer": {"login": "owner"}}],
    }]}
    monkeypatch.setattr(pilot, "gh_api", lambda _path: environment)
    pilot.check_environment()
    environment["can_admins_bypass"] = True
    with pytest.raises(ValueError, match="without admin bypass"):
        pilot.check_environment()
    environment["can_admins_bypass"] = False
    environment["protection_rules"][0]["reviewers"] = []
    with pytest.raises(ValueError, match="owner as reviewer"):
        pilot.check_environment()


def test_candidate_run_must_have_exact_successful_provenance(monkeypatch):
    monkeypatch.setenv("GITHUB_REPOSITORY", "owner/repo")
    monkeypatch.setenv("GITHUB_SHA", "current")
    monkeypatch.setenv("CANDIDATE_RUN_ID", "42")
    run = {"workflow_id": 7, "event": "workflow_dispatch", "head_branch": "main",
           "head_sha": "current", "status": "completed", "conclusion": "success"}
    jobs = [{"name": name, "conclusion": "success"} for name in (
        "Build candidate distributions", "Publish to TestPyPI", "Verify exact TestPyPI candidate"
    )]

    def api(path):
        if "/workflows/" in path:
            return {"id": 7}
        if "/jobs?" in path:
            return {"jobs": jobs}
        return run

    monkeypatch.setattr(pilot, "gh_api", api)
    pilot.check_candidate_run()
    run["head_sha"] = "old"
    with pytest.raises(ValueError, match="current main"):
        pilot.check_candidate_run()
    run["head_sha"] = "current"
    jobs.pop()
    with pytest.raises(ValueError, match="smoke-test"):
        pilot.check_candidate_run()


def test_promotion_requires_owner_approval_even_for_owner_trigger(monkeypatch):
    monkeypatch.setenv("GITHUB_REPOSITORY", "owner/repo")
    monkeypatch.setenv("GITHUB_RUN_ID", "123")
    monkeypatch.setenv("GITHUB_ACTOR", "owner")
    approvals = [{"state": "approved", "user": {"type": "User", "login": "other"},
                  "environments": [{"name": "pypi"}]}]
    monkeypatch.setattr(pilot, "gh_api", lambda _path: approvals)
    with pytest.raises(ValueError, match="owner PyPI"):
        pilot.check_deployment_approval()
    approvals[0]["user"]["login"] = "owner"
    pilot.check_deployment_approval()


def test_release_requires_owner_merge_and_all_main_ci(monkeypatch):
    monkeypatch.setenv("GITHUB_REPOSITORY", "owner/repo")
    monkeypatch.setenv("GITHUB_SHA", "merge")
    pr = {"merge_commit_sha": "merge", "merged_at": "2027-01-02T00:00:00Z", "number": 12,
          "base": {"ref": "main"}, "head": {"sha": "head"},
          "user": {"login": "owner"}, "merged_by": {"login": "owner", "type": "User"}}
    reviews = []
    jobs = [{"name": name, "conclusion": "success"} for name in pilot.CI_JOBS]

    def api(path):
        if "/commits/" in path:
            return [pr]
        if "/reviews?" in path:
            return reviews
        if path.endswith("/pulls/12"):
            return pr
        if "/workflows/" in path:
            return {"workflow_runs": [{"id": 5, "head_sha": "merge",
                                       "status": "completed", "conclusion": "success"}]}
        return {"jobs": jobs}

    monkeypatch.setattr(pilot, "gh_api", api)
    monkeypatch.setattr(pilot, "git", lambda *args: (
        '__version__ = "1.0.0"' if args[1].startswith("merge^")
        else '__version__ = "1.0.1"'
    ))
    pilot.check_release_gates()
    pr["merged_by"]["login"] = "other"
    with pytest.raises(ValueError, match="owner must merge"):
        pilot.check_release_gates()
    pr["merged_by"]["login"] = "owner"
    reviews.append({"state": "CHANGES_REQUESTED", "commit_id": "head",
                    "submitted_at": "2027-01-01T00:00:00Z",
                    "user": {"login": "reviewer", "type": "User"}})
    with pytest.raises(ValueError, match="changes-requested"):
        pilot.check_release_gates()
    reviews.clear()
    jobs.pop()
    with pytest.raises(ValueError, match="every required job"):
        pilot.check_release_gates()
