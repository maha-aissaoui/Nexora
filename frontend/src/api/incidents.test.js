import { describe, expect, it } from 'vitest';
import { normalizeIncident } from './incidents.js';
import { buildSampleIncidents } from './sampleData.js';

const raw = () => buildSampleIncidents(Date.parse('2026-11-30T12:00:00Z'))[0];

describe('normalizeIncident', () => {
  it('maps the backend document and parses naive timestamps as UTC', () => {
    const i = normalizeIncident(raw());
    expect(i.incidentId).toBe('INC-7F3A91C2');
    expect(i.id).toHaveLength(24);
    expect(i.createdAt.toISOString()).toBe('2026-11-30T11:48:00.000Z');
    expect(i.observations[0].details.http_status).toBe(503);
  });
  it('sorts observations newest first', () => {
    const doc = raw();
    doc.observations = [
      { at: '2026-11-30T10:00:00', state: 'a', details: {} },
      { at: '2026-11-30T11:00:00', state: 'b', details: {} },
    ];
    expect(normalizeIncident(doc).observations.map((o) => o.state)).toEqual(['b', 'a']);
  });
  it('preserves resolution time, source, and execution reference', () => {
    const incident = normalizeIncident({
      ...raw(),
      status: 'RESOLVED',
      resolved_at: '2026-11-30T12:00:00Z',
      resolution_source: 'workflow',
      resolution_execution_id: 'exec-123',
    });
    expect(incident.resolvedAt.toISOString()).toBe('2026-11-30T12:00:00.000Z');
    expect(incident.resolutionSource).toBe('workflow');
    expect(incident.resolutionExecutionId).toBe('exec-123');
  });
  it('rejects documents missing required fields instead of inventing data', () => {
    const doc = raw();
    delete doc.service;
    expect(() => normalizeIncident(doc)).toThrow(/service/);
    expect(() => normalizeIncident(null)).toThrow();
    expect(() => normalizeIncident({ ...raw(), created_at: 'yesterday' })).toThrow(/created_at/);
  });
  it('keeps unknown status values rather than dropping the incident', () => {
    expect(normalizeIncident({ ...raw(), status: 'ESCALATED' }).status).toBe('ESCALATED');
  });
});
