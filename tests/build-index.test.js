/**
 * Integration tests for the search index build pipeline
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';

const INDEX_PATH = './public/assets/javascript/search-data.json';

// Annotations come from the remote IIIF API, so they can't be derived locally.
// These are a deliberate snapshot: update them when annotations are added upstream.
const EXPECTED_ANNOTATIONS = {
  'Annotations: Bleak House': 193,
  'Annotations: David Copperfield': 202,
  'Annotations: Hard Times': 105,
  'Annotations: Little Dorrit': 541,
};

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
const EXPECTED_TOTAL =
  sum(EXPECTED_ANNOTATIONS) + sum(EXPECTED_WORKING_NOTES) + EXPECTED_SITE_CONTENT;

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

  it('should contain one document per annotation, Working Note, and MDX page', () => {
    const docCount = Object.keys(indexData.docs).length;
    expect(docCount).toBe(EXPECTED_TOTAL);
  });

  it('should contain the expected number of annotations', () => {
    const annotations = Object.values(indexData.docs).filter(doc =>
      doc.type.startsWith('Annotations:')
    );
    expect(annotations.length).toBe(sum(EXPECTED_ANNOTATIONS));
  });

  it('should contain one Working Notes document per text file in textfiles/', () => {
    const workingNotes = Object.values(indexData.docs).filter(doc =>
      doc.type.startsWith('Working Notes:')
    );
    expect(workingNotes.length).toBe(sum(EXPECTED_WORKING_NOTES));
  });

  it('should contain one Site Content document per MDX page in src/pages/', () => {
    const siteContent = Object.values(indexData.docs).filter(doc =>
      doc.type === 'Site Content'
    );
    expect(EXPECTED_SITE_CONTENT).toBeGreaterThan(0);
    expect(siteContent.length).toBe(EXPECTED_SITE_CONTENT);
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

  it('should have correct breakdown by novel', () => {
    const expectedCounts = {
      ...EXPECTED_ANNOTATIONS,
      ...EXPECTED_WORKING_NOTES,
      'Site Content': EXPECTED_SITE_CONTENT,
    };

    const actualCounts = {};
    Object.values(indexData.docs).forEach(doc => {
      actualCounts[doc.type] = (actualCounts[doc.type] || 0) + 1;
    });

    Object.entries(expectedCounts).forEach(([type, expectedCount]) => {
      expect(actualCounts[type]).toBe(expectedCount);
    });
  });
});
