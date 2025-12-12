import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const dataPath = join(process.cwd(), 'data', 'sample', 'incidents.geojson');
const geojson = JSON.parse(readFileSync(dataPath, 'utf-8'));

const requiredProps = ['id', 'title', 'type', 'datetime', 'severity', 'province', 'location', 'casualties', 'source', 'source_url', 'media'];

describe('GeoJSON sample validity', () => {
  it('has FeatureCollection with features', () => {
    expect(geojson.type).toBe('FeatureCollection');
    expect(Array.isArray(geojson.features)).toBe(true);
    expect(geojson.features.length).toBeGreaterThanOrEqual(5);
  });

  it('every feature has required properties', () => {
    geojson.features.forEach((f) => {
      expect(f.type).toBe('Feature');
      expect(f.geometry?.type).toBe('Point');
      expect(Array.isArray(f.geometry.coordinates)).toBe(true);
      requiredProps.forEach((key) => {
        expect(f.properties).toHaveProperty(key);
      });
      expect(typeof f.properties.datetime).toBe('string');
      expect(['flood', 'eruption', 'fire']).toContain(f.properties.type);
    });
  });
});
