/**
 * Integration tests for the search index build pipeline
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';

const INDEX_PATH = './public/assets/javascript/search-data.json';

// Annotations come from the remote IIIF API and change whenever editor drafts
// are published, so they are checked for presence and shape, not exact counts.

// Working Notes and Site Content are derived from the same local sources the
// index builder reads, so adding a page or transcription doesn't break the tests.
const NOVELS = ['Bleak House', 'David Copperfield', 'Hard Times', 'Little Dorrit'];

function countWorkingNotes(novel) {
  return readdirSync(join('textfiles', novel)).filter((f) => f.endsWith('.txt')).length;
}

function countMdxPages() {
  return readdirSync('src/pages', { recursive: true }).filter((f) => f.endsWith('.mdx')).length;
}

const EXPECTED_WORKING_NOTES = Object.fromEntries(
  NOVELS.map((novel) => [`Working Notes: ${novel}`, countWorkingNotes(novel)])
);
const EXPECTED_SITE_CONTENT = countMdxPages();

const sum = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);

// The index is committed (the dev server serves it) and rebuilt on deploy, so
// a count mismatch against local sources usually means it is out of date.
const STALE =
  'search-data.json is out of date with textfiles/ or src/pages/: run `pnpm run build:index` and commit it';

const KNOWN_TYPES = new Set([
  ...NOVELS.map((novel) => `Annotations: ${novel}`),
  ...Object.keys(EXPECTED_WORKING_NOTES),
  'Site Content',
]);

describe('Search Index Build', () => {
  let indexData;

  beforeAll(() => {
    // Load the built search index
    expect(existsSync(INDEX_PATH)).toBe(true);
    const rawData = readFileSync(INDEX_PATH, 'utf-8');
    indexData = JSON.parse(rawData);
  });

  it('should have docs and index properties', () => {
    expect(indexData).toHaveProperty('docs');
    expect(indexData).toHaveProperty('index');
    expect(typeof indexData.docs).toBe('object');
    expect(typeof indexData.index).toBe('object');
  });

  it('should contain only annotations, Working Notes, and site pages of published novels', () => {
    const unknown = [...new Set(Object.values(indexData.docs).map((doc) => doc.type))].filter(
      (type) => !KNOWN_TYPES.has(type)
    );
    expect(unknown, `Unexpected document types: ${unknown.join(', ')}`).toHaveLength(0);
  });

  it('should contain annotations for every published novel', () => {
    for (const novel of NOVELS) {
      const count = Object.values(indexData.docs).filter(
        (doc) => doc.type === `Annotations: ${novel}`
      ).length;
      expect(count, `No annotations indexed for ${novel}`).toBeGreaterThan(0);
    }
  });

  it('should contain one Working Notes document per text file in textfiles/', () => {
    const workingNotes = Object.values(indexData.docs).filter(doc =>
      doc.type.startsWith('Working Notes:')
    );
    expect(workingNotes.length, STALE).toBe(sum(EXPECTED_WORKING_NOTES));
  });

  it('should contain one Site Content document per MDX page in src/pages/', () => {
    const siteContent = Object.values(indexData.docs).filter(doc =>
      doc.type === 'Site Content'
    );
    expect(EXPECTED_SITE_CONTENT).toBeGreaterThan(0);
    expect(siteContent.length, STALE).toBe(EXPECTED_SITE_CONTENT);
  });

  it('should have all required fields on each document', () => {
    const requiredFields = ['id', 'title', 'url', 'type', 'content'];
    const docs = Object.values(indexData.docs);

    docs.forEach(doc => {
      requiredFields.forEach(field => {
        expect(doc).toHaveProperty(field);
      });
    });
  });

  it('should have valid URLs for annotations', () => {
    const annotations = Object.values(indexData.docs).filter(doc =>
      doc.type.startsWith('Annotations:')
    );

    annotations.forEach(doc => {
      expect(doc.url).toMatch(/^\/notes\/.+\/mirador\?canvas=.+&annotationid=.+$/);
    });
  });

  it('should have valid URLs for working notes', () => {
    const workingNotes = Object.values(indexData.docs).filter(doc =>
      doc.type.startsWith('Working Notes:')
    );

    workingNotes.forEach(doc => {
      expect(doc.url).toMatch(/^\/notes\/.+\/mirador\?canvas=.+$/);
      expect(doc.url).not.toContain('annotationid');
    });
  });

  it('should have valid URLs for site content', () => {
    const siteContent = Object.values(indexData.docs).filter(doc =>
      doc.type === 'Site Content'
    );

    siteContent.forEach(doc => {
      expect(doc.url).toMatch(/^\//);
      expect(doc.url).not.toContain('mirador');
    });
  });

  it('should have the right count for each novel\'s Working Notes and for site pages', () => {
    const expectedCounts = {
      ...EXPECTED_WORKING_NOTES,
      'Site Content': EXPECTED_SITE_CONTENT,
    };

    const actualCounts = {};
    Object.values(indexData.docs).forEach(doc => {
      actualCounts[doc.type] = (actualCounts[doc.type] || 0) + 1;
    });

    Object.entries(expectedCounts).forEach(([type, expectedCount]) => {
      expect(actualCounts[type], `${type}: ${STALE}`).toBe(expectedCount);
    });
  });
});
