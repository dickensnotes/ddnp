/**
 * Guards against drift between the two Python dependency lists.
 * pyproject.toml is the source of truth; requirements.txt exists for Vercel.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';

function pyprojectDependencies() {
  const toml = readFileSync('./pyproject.toml', 'utf-8');
  const block = toml.match(/^dependencies\s*=\s*\[([\s\S]*?)\]/m);
  if (!block) throw new Error('No [project].dependencies array in pyproject.toml');
  return [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

function requirementsTxt() {
  return readFileSync('./requirements.txt', 'utf-8')
    .split('\n')
    .map((line) => line.replace(/#.*/, '').trim())
    .filter(Boolean);
}

describe('Python dependencies', () => {
  it('lists the same requirements in pyproject.toml and requirements.txt', () => {
    const normalize = (reqs) => reqs.map((r) => r.replace(/\s+/g, '').toLowerCase()).sort();
    expect(normalize(requirementsTxt())).toEqual(normalize(pyprojectDependencies()));
  });
});
