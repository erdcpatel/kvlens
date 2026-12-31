## Summary
<!-- Briefly describe what changed and why. -->

## Type of Change
- [ ] Bug fix
- [ ] New feature / UX polish
- [ ] Documentation
- [ ] CI / packaging / dependencies

## Verification
- [ ] Python lint: `ruff check backend`
- [ ] Frontend: `cd frontend && npm run typecheck && npm run lint && npm test && npm run build`
- [ ] Backend: `pytest -q`
- [ ] Package: `python -m build --sdist --wheel && python -m twine check dist/*`
- [ ] Visual QA checked in **Dark** and **Light** modes (if UI changed)
- [ ] Docs updated (if flags, env vars, or behavior changed)
