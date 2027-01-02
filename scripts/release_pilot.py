#!/usr/bin/env python3
"""Fail-closed helpers for release proposals and TestPyPI candidates."""

import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import urlopen

PYPI = "https://pypi.org"
TESTPYPI = "https://test.pypi.org"
CI_JOBS = {
    "Frontend (typecheck, lint, test, build)",
    "Python lint (Ruff)",
    "Wheel packaging smoke check",
    *(f"Backend pytest (Python {version} / {os_name})"
      for version in ("3.11", "3.12", "3.13")
      for os_name in ("ubuntu-latest", "macos-latest")),
}
PACKAGE_PATHS = (
    "backend/app", "frontend/src", "frontend/public", "frontend/index.html",
    "frontend/package.json", "frontend/package-lock.json", "frontend/vite.config.ts",
    "frontend/tsconfig.json", "pyproject.toml", "README.md", "LICENSE",
    "docs/installation.md", "docs/usage.md", "CODE_OF_CONDUCT.md",
    "CONTRIBUTING.md", "SECURITY.md",
)


def registry_json(registry, version=None):
    suffix = f"/{version}" if version else ""
    try:
        with urlopen(f"{registry}/pypi/kvlens{suffix}/json", timeout=30) as response:
            return json.load(response)
    except HTTPError as exc:
        if exc.code == 404:
            return None
        raise


def check_unused(version):
    if not re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)", version):
        raise ValueError(f"Expected a stable three-component version, got {version!r}")
    for registry in (PYPI, TESTPYPI):
        if registry_json(registry, version) is not None:
            raise ValueError(f"{version} already exists on {registry}; choose a new version")


def next_version(version):
    match = re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)", version)
    if not match:
        raise ValueError(f"Expected a stable three-component version, got {version!r}")
    major, minor, patch = map(int, match.groups())
    for offset in range(1, 101):
        candidate = f"{major}.{minor}.{patch + offset}"
        if all(registry_json(registry, candidate) is None for registry in (PYPI, TESTPYPI)):
            return candidate
    raise ValueError("No unused patch version found in the next 100 versions")


def verify_candidate(version, directory, registry=TESTPYPI):
    directory = Path(directory)
    files = sorted(directory.iterdir())
    wheels = [p for p in files if p.name.endswith(".whl")]
    sdists = [p for p in files if p.name.endswith(".tar.gz")]
    if len(files) != 2 or len(wheels) != 1 or len(sdists) != 1:
        raise ValueError("Expected exactly one wheel and one sdist")
    expected = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in files}
    for attempt in range(12):
        data = registry_json(registry, version)
        published = {} if data is None else {
            entry["filename"]: entry for entry in data["urls"]
        }
        if set(published) == set(expected):
            break
        if attempt == 11:
            raise ValueError(f"{registry} did not expose exactly the candidate files")
        time.sleep(10)
    for name, digest in expected.items():
        if published[name]["digests"]["sha256"] != digest:
            raise ValueError(f"{registry} digest differs for {name}")
    wheel = wheels[0]
    with urlopen(published[wheel.name]["url"], timeout=60) as response:
        downloaded = response.read()
    if hashlib.sha256(downloaded).hexdigest() != expected[wheel.name]:
        raise ValueError(f"Downloaded {registry} wheel differs from the built candidate")
    output = directory.parent / ("testpypi-download" if registry == TESTPYPI else "pypi-download")
    output.mkdir(exist_ok=True)
    (output / wheel.name).write_bytes(downloaded)
    print(f"Verified {registry} wheel and sdist SHA-256 for {version}")


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def gh_api(path):
    return json.loads(subprocess.check_output(["gh", "api", path], text=True))


def check_environment():
    repo = os.environ["GITHUB_REPOSITORY"]
    owner = repo.split("/", 1)[0].lower()
    environment = gh_api(f"repos/{repo}/environments/pypi")
    rules = environment.get("protection_rules", [])
    if environment.get("can_admins_bypass") is not False or not any(
        rule.get("type") == "required_reviewers"
        and any(reviewer.get("type") == "User"
                and reviewer.get("reviewer", {}).get("login", "").lower() == owner
                for reviewer in rule.get("reviewers", []))
        for rule in rules
    ):
        raise ValueError("PyPI environment must require the owner as reviewer without admin bypass")


def check_deployment_approval():
    repo = os.environ["GITHUB_REPOSITORY"]
    run_id = os.environ["GITHUB_RUN_ID"]
    approvals = gh_api(f"repos/{repo}/actions/runs/{run_id}/approvals")
    owner = repo.split("/", 1)[0].lower()
    if not any(
        approval.get("state") == "approved"
        and approval.get("user", {}).get("type") == "User"
        and approval["user"].get("login", "").lower() == owner
        and any(env.get("name") == "pypi" for env in approval.get("environments", []))
        for approval in approvals
    ):
        raise ValueError("No owner PyPI environment approval found for this run")


def check_candidate_run():
    repo = os.environ["GITHUB_REPOSITORY"]
    candidate_id = os.environ.get("CANDIDATE_RUN_ID", "")
    if not re.fullmatch(r"[1-9]\d*", candidate_id):
        raise ValueError("A numeric TestPyPI candidate run ID is required")
    run = gh_api(f"repos/{repo}/actions/runs/{candidate_id}")
    workflow = gh_api(f"repos/{repo}/actions/workflows/release.yml")
    if (run.get("workflow_id") != workflow["id"]
            or run.get("event") != "workflow_dispatch"
            or run.get("head_branch") != "main"
            or run.get("head_sha") != os.environ["GITHUB_SHA"]
            or run.get("status") != "completed"
            or run.get("conclusion") != "success"):
        raise ValueError("Candidate must be a successful release workflow run on the current main commit")
    jobs = gh_api(f"repos/{repo}/actions/runs/{candidate_id}/jobs?per_page=100")["jobs"]
    success = {job["name"] for job in jobs if job.get("conclusion") == "success"}
    if not {"Build candidate distributions", "Publish to TestPyPI",
            "Verify exact TestPyPI candidate"} <= success:
        raise ValueError("Candidate run must successfully build, publish and smoke-test TestPyPI")


def check_release_gates():
    repo = os.environ["GITHUB_REPOSITORY"]
    sha = os.environ["GITHUB_SHA"]
    prs = gh_api(f"repos/{repo}/commits/{sha}/pulls?per_page=100")
    merged = [pr for pr in prs if pr.get("merge_commit_sha") == sha
              and pr.get("merged_at") and pr["base"]["ref"] == "main"]
    if len(merged) != 1:
        raise ValueError("Current main commit must be the merge commit of exactly one release PR")
    pr = gh_api(f"repos/{repo}/pulls/{merged[0]['number']}")
    owner = repo.split("/", 1)[0].lower()
    if (pr.get("merge_commit_sha") != sha or not pr.get("merged_at")
            or (pr.get("merged_by") or {}).get("type") != "User"
            or (pr.get("merged_by") or {}).get("login", "").lower() != owner):
        raise ValueError("The repository owner must merge the release PR")
    current_source = git("show", f"{sha}:backend/app/__init__.py")
    previous_source = git("show", f"{sha}^:backend/app/__init__.py")
    version_pattern = r'^__version__ = "([^"]+)"$'
    current_version = re.search(version_pattern, current_source, re.MULTILINE)
    previous_version = re.search(version_pattern, previous_source, re.MULTILINE)
    if not current_version or not previous_version or current_version[1] == previous_version[1]:
        raise ValueError("The approved merge must change the package version")
    reviews = gh_api(f"repos/{repo}/pulls/{pr['number']}/reviews?per_page=100")
    if len(reviews) == 100:
        raise ValueError("Too many reviews to validate safely")
    latest = {}
    for review in reviews:
        if (review["state"] in ("APPROVED", "CHANGES_REQUESTED", "DISMISSED")
                and review.get("submitted_at") and review["submitted_at"] <= pr["merged_at"]):
            latest[review["user"]["login"]] = review
    if any(review["state"] == "CHANGES_REQUESTED" for review in latest.values()):
        raise ValueError("Release PR has an outstanding changes-requested review")
    runs = gh_api(f"repos/{repo}/actions/workflows/ci.yml/runs?head_sha={sha}&event=push&per_page=100")
    for run in runs["workflow_runs"]:
        if run["head_sha"] != sha or run["status"] != "completed" or run["conclusion"] != "success":
            continue
        jobs = gh_api(f"repos/{repo}/actions/runs/{run['id']}/jobs?per_page=100")["jobs"]
        passed = {job["name"] for job in jobs if job["conclusion"] == "success"}
        if CI_JOBS <= passed:
            print(f"Verified owner-merged PR #{pr['number']} and main CI run {run['id']}")
            return
    raise ValueError("No successful main CI run contains every required job")


def proposal_plan():
    current = registry_json(PYPI)
    if current is None:
        raise ValueError("Cannot determine the current PyPI release")
    version = current["info"]["version"]
    source = Path("backend/app/__init__.py").read_text()
    if not re.search(rf'^__version__ = "{re.escape(version)}"$', source, re.MULTILINE):
        raise ValueError("main's version differs from PyPI; investigate the existing release first")
    baseline = git("log", "-1", "--format=%H", "-S", f'__version__ = "{version}"',
                   "--", "backend/app/__init__.py")
    if not baseline:
        raise ValueError("Cannot locate the published version's source commit")
    subprocess.run(["git", "merge-base", "--is-ancestor", baseline, "HEAD"], check=True)
    changed = git("diff", "--name-only", baseline, "HEAD", "--", *PACKAGE_PATHS)
    if not changed:
        print(f"No package-relevant changes since version commit {baseline}; no proposal.")
        return None
    prs = json.loads(subprocess.check_output(
        ["gh", "pr", "list", "--state", "open", "--base", "main",
         "--limit", "1000", "--json", "headRefName"], text=True
    ))
    if len(prs) == 1000:
        raise ValueError("Too many open PRs to check safely for an existing release proposal")
    if any(pr["headRefName"].startswith("automation/release-v") for pr in prs):
        print("An automated release PR is already open; no new proposal.")
        return None
    candidate = next_version(version)
    return version, candidate, baseline


def update_versions(old, new):
    source_path = Path("backend/app/__init__.py")
    package_path = Path("frontend/package.json")
    lock_path = Path("frontend/package-lock.json")
    source = source_path.read_text()
    package = package_path.read_text()
    lock = lock_path.read_text()
    package_data, lock_data = json.loads(package), json.loads(lock)
    if (package_data.get("version") != old or lock_data.get("version") != old
            or lock_data.get("packages", {}).get("", {}).get("version") != old):
        raise ValueError("Frontend version declarations do not match the published version")
    source, source_count = re.subn(
        rf'^__version__ = "{re.escape(old)}"$', f'__version__ = "{new}"',
        source, flags=re.MULTILINE,
    )
    package, package_count = re.subn(
        rf'^(  "version": "){re.escape(old)}(",)$', rf'\g<1>{new}\2',
        package, flags=re.MULTILINE,
    )
    lock, lock_count = re.subn(
        rf'^(  "version": "){re.escape(old)}(",)$', rf'\g<1>{new}\2',
        lock, flags=re.MULTILINE,
    )
    lock, root_count = re.subn(
        rf'(?ms)^  "packages": \{{\n    "": \{{\n'
        rf'(?P<prefix>      "name": "[^"\n]+",\n      "version": ")'
        rf'{re.escape(old)}(?P<suffix>",)$',
        rf'  "packages": {{\n    "": {{\n\g<prefix>{new}\g<suffix>',
        lock,
    )
    if (source_count, package_count, lock_count, root_count) != (1, 1, 1, 1):
        raise ValueError("Unexpected version file format; refusing to create a partial version bump")
    source_path.write_text(source)
    package_path.write_text(package)
    lock_path.write_text(lock)


def create_proposal(old, version, baseline):
    if not re.fullmatch(r"[0-9a-f]{40,64}", baseline):
        raise ValueError("Invalid baseline commit")
    check_unused(version)
    if next_version(old) != version:
        raise ValueError("Suggested version is no longer the next available version")
    branch = f"automation/release-v{version}"
    if git("ls-remote", "--heads", "origin", f"refs/heads/{branch}"):
        raise ValueError(f"Branch {branch} already exists; inspect any unfinished proposal manually")
    update_versions(old, version)
    subprocess.run(["git", "checkout", "-b", branch], check=True)
    subprocess.run(["git", "config", "user.name", "kvlens-release[bot]"], check=True)
    subprocess.run(["git", "config", "user.email", "kvlens-release[bot]@users.noreply.github.com"], check=True)
    subprocess.run(["git", "add", "backend/app/__init__.py", "frontend/package.json",
                    "frontend/package-lock.json"], check=True)
    subprocess.run(["git", "commit", "-m", f"chore: release v{version}"], check=True)
    subprocess.run(["git", "fetch", "origin", "main"], check=True)
    if git("rev-parse", "origin/main") != os.environ["GITHUB_SHA"]:
        raise ValueError("main changed during proposal creation; retry on the latest main")
    subprocess.run(["git", "push", "origin", f"HEAD:refs/heads/{branch}"], check=True)
    template = Path(".github/PULL_REQUEST_TEMPLATE.md").read_text()
    body = (template + "\n"
            f"Automated version proposal: **{version}**. Review package changes since "
            f"`{baseline}`; this comparison point is not verified PyPI provenance. "
            "Confirm the version is unused, required checks pass, and security fixes "
            "are reflected in the wheel's Requires-Dist. Follow "
            "`docs/release-automation.md` for TestPyPI and approved PyPI promotion.\n\n"
            "The proposal generator did not run verification commands. "
            "Required CI results must be checked before merging. "
            "Visual QA is not applicable to this version-only change.\n")
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8") as body_file:
        body_file.write(body)
        body_file.flush()
        subprocess.run(["gh", "pr", "create", "--base", "main", "--head", branch,
                        "--title", f"chore: release v{version}", "--body-file", body_file.name],
                       check=True)


def main(args):
    if len(args) == 1 and args[0] == "proposal-plan":
        plan = proposal_plan()
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
            if plan:
                print(f"current={plan[0]}\nversion={plan[1]}\nbaseline={plan[2]}", file=output)
    elif len(args) == 1 and args[0] == "create-proposal":
        create_proposal(os.environ["CURRENT_VERSION"], os.environ["PROPOSED_VERSION"],
                        os.environ["BASELINE_SHA"])
    elif len(args) == 1 and args[0] == "check-release-gates":
        check_release_gates()
    elif len(args) == 1 and args[0] == "check-environment":
        check_environment()
    elif len(args) == 1 and args[0] == "check-deployment-approval":
        check_deployment_approval()
    elif len(args) == 1 and args[0] == "check-candidate-run":
        check_candidate_run()
    elif len(args) == 2 and args[0] == "check-unused":
        check_unused(args[1])
    elif len(args) == 2 and args[0] == "check-production-unused":
        if registry_json(PYPI, args[1]) is not None:
            raise ValueError(f"{args[1]} already exists on PyPI")
    elif len(args) == 3 and args[0] == "verify-candidate":
        verify_candidate(args[1], args[2])
    elif len(args) == 3 and args[0] == "verify-production":
        verify_candidate(args[1], args[2], PYPI)
    else:
        raise ValueError("Unknown release helper command or incorrect arguments")


if __name__ == "__main__":
    main(sys.argv[1:])
