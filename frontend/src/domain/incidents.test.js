import { describe, expect, it } from 'vitest';
import { buildSampleIncidents } from '../api/sampleData.js';
import { normalizeIncident } from '../api/incidents.js';
import { MONITORED_COMPONENTS } from '../config/components.js';
import { deriveAllComponents, deriveComponentStatus, filterIncidents, paginate, sortIncidents, summarizeInfrastructure } from './incidents.js';

const NOW = Date.parse('2026-11-30T12:00:00Z');
const incidents = buildSampleIncidents(NOW).map(normalizeIncident);
const comp = (id) => MONITORED_COMPONENTS.find((c) => c.id === id);

describe('component state derivation', () => {
  it('separates systemd state from health: active unit, HTTP 503 => degraded', () => {
    const s = deriveComponentStatus(comp('compta-service'), incidents);
    expect(s.state).toBe('degraded');
    expect(s.systemd.label).toBe('Active');
    expect(s.health.label).toBe('HTTP 503');
    expect(s.lead.incidentId).toBe('INC-7F3A91C2');
  });
  it('maps a failed job and a needs-human incident to attention', () => {
    const s = deriveComponentStatus(comp('compta-daily-report.service'), incidents);
    expect(s.state).toBe('failed');
    expect(s.health.label).toBe('Not applicable');
  });
  it('does not claim health when nothing is open: only "clear"', () => {
    const s = deriveComponentStatus(comp('rh-service'), incidents);
    expect(s.state).toBe('clear');
    expect(s.lead).toBeNull();
    expect(s.lastReport).toBeInstanceOf(Date);
  });
  it('treats stopped units as not health-checked', () => {
    const stopped = incidents.filter((i) => i.type === 'SERVICE_STOPPED').map((i) => ({ ...i, status: 'OPEN', service: 'rh-service' }));
    const s = deriveComponentStatus(comp('rh-service'), stopped);
    expect(s.state).toBe('stopped');
    expect(s.systemd.label).toBe('Inactive');
    expect(s.health.label).toBe('Not checked');
  });
  it('summarises counts from real data', () => {
    const sum = summarizeInfrastructure(deriveAllComponents(incidents), incidents);
    expect(sum).toMatchObject({ total: 3, clear: 1, attention: 2, openIncidents: 1, needsHuman: 1 });
  });
});

describe('filter, sort, paginate', () => {
  it('filters by host, text and date range', () => {
    expect(filterIncidents(incidents, { host: 'nexora-vm-02' }).every((i) => i.hostId === 'nexora-vm-02')).toBe(true);
    expect(filterIncidents(incidents, { q: 'inc-7f3a' })).toHaveLength(1);
    expect(filterIncidents(incidents, { q: 'health check failed' }).every((i) => i.type === 'HEALTH_CHECK_FAILED')).toBe(true);
    expect(filterIncidents(incidents, { from: '2099-01-01' })).toHaveLength(0);
  });
  it('sorts both directions', () => {
    expect(sortIncidents(incidents, 'created', 'desc')[0].incidentId).toBe('INC-7F3A91C2');
    expect(sortIncidents(incidents, 'created', 'asc').at(-1).incidentId).toBe('INC-7F3A91C2');
  });
  it('paginates and clamps the page', () => {
    const p = paginate(incidents, 99, 15);
    expect(p).toMatchObject({ page: 2, pages: 2, total: 16, from: 16, to: 16 });
    expect(paginate([], 1, 15)).toMatchObject({ from: 0, to: 0, pages: 1 });
  });
});
