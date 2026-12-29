import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(frontendDir, '..');
const backendDir = path.join(repoRoot, 'backend');

function resolvePython() {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  const repoVenv = path.join(repoRoot, '.venv', 'bin', 'python');
  if (fs.existsSync(repoVenv)) return repoVenv;
  if (process.env.VIRTUAL_ENV) {
    const venvPy = path.join(process.env.VIRTUAL_ENV, 'bin', 'python');
    if (fs.existsSync(venvPy)) return venvPy;
  }
  return 'python3';
}

const tmpSchema = path.join(os.tmpdir(), `kvlens-openapi-${process.pid}.json`);
const outFile = path.join(frontendDir, 'src', 'lib', 'api-types.ts');

try {
  const pythonBin = resolvePython();
  const schemaJson = execFileSync(
    pythonBin,
    ['-c', 'import json; from app.main import app; print(json.dumps(app.openapi(), indent=2))'],
    {
      cwd: repoRoot,
      env: { ...process.env, PYTHONPATH: backendDir },
      encoding: 'utf-8',
      maxBuffer: 20 * 1024 * 1024,
    },
  );
  fs.writeFileSync(tmpSchema, schemaJson, 'utf-8');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const bin = path.join(frontendDir, 'node_modules', '.bin', 'openapi-typescript');
  execFileSync(bin, [tmpSchema, '-o', outFile], {
    cwd: frontendDir,
    stdio: 'inherit',
  });
} finally {
  if (fs.existsSync(tmpSchema)) {
    fs.unlinkSync(tmpSchema);
  }
}
