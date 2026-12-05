import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../config/env.js';
import { approveExecution, createExecution, rejectExecution } from './executions.js';

const workflow = {
  workflow_id: 'WF-TEMP-RECOVERY',
  name: 'Temporary Files Recovery',
  version: 1,
  enabled: true,
  mode: 'SUGGESTION',
  trigger: { service: 'compta-daily-report.service', type: 'JOB_FAILED' },
  steps: [
    { action: 'CHECK_DIRECTORY', params: {} },
    { action: 'REQUEST_APPROVAL', params: {} },
    { action: 'CLEAN_TEMP', params: {} },
    { action: 'VERIFY_DIRECTORY', params: {} },
    { action: 'RUN_PREDEFINED_JOB', params: { job: 'daily-report' } },
  ],
};

const execution = (status, steps = []) => ({
  execution_id: 'exec-temp-1',
  workflow_id: workflow.workflow_id,
  workflow_version: 1,
  incident_id: null,
  status,
  created_at: '2026-12-01T10:00:00Z',
  started_at: status === 'PENDING_APPROVAL' ? null : '2026-12-01T10:01:00Z',
  finished_at: status === 'PENDING_APPROVAL' ? null : '2026-12-01T10:02:00Z',
  notification: null,
  steps,
});

const response = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

describe('manual Temporary Files execution API', () => {
  let useMocks;

  beforeEach(() => {
    useMocks = config.useMocks;
    config.useMocks = false;
  });

  afterEach(() => {
    config.useMocks = useMocks;
    vi.unstubAllGlobals();
  });

  it('creates a pending execution with a null incident id', async () => {
    const fetch = vi.fn(async (url, options = {}) => {
      if (url.endsWith('/executions') && options.method === 'POST') {
        return response(execution('PENDING_APPROVAL'));
      }
      if (url.endsWith('/workflows/WF-TEMP-RECOVERY')) return response(workflow);
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetch);

    const result = await createExecution({
      workflowId: workflow.workflow_id,
      incidentId: null,
    });

    expect(result.status).toBe('PENDING_APPROVAL');
    expect(result.incidentId).toBeNull();
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      workflow_id: 'WF-TEMP-RECOVERY',
      incident_id: null,
    });
  });

  it('returns all five real step results after approval', async () => {
    const steps = workflow.steps.map((step) => ({
      ...step,
      status: 'SUCCEEDED',
      result: { checked: step.action },
      checked_at: '2026-12-01T10:01:00Z',
    }));
    const fetch = vi.fn(async (url) => {
      if (url.endsWith('/executions/exec-temp-1/approve')) {
        return response(execution('SUCCEEDED', steps));
      }
      if (url.endsWith('/workflows/WF-TEMP-RECOVERY')) return response(workflow);
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetch);

    const result = await approveExecution('exec-temp-1');

    expect(result.status).toBe('SUCCEEDED');
    expect(result.steps.map((step) => step.action)).toEqual(workflow.steps.map((step) => step.action));
    expect(result.steps[2].result).toContain('"checked":"CLEAN_TEMP"');
  });

  it('preserves backend failure status and the Agent error result', async () => {
    const failure = execution('FAILED', [
      {
        action: 'CLEAN_TEMP',
        params: {},
        status: 'FAILED',
        result: { error: 'Agent cleanup failed: permission denied' },
        checked_at: '2026-12-01T10:01:00Z',
      },
    ]);
    failure.notification = "Echec de l'action CLEAN_TEMP";
    const fetch = vi.fn(async (url) => {
      if (url.endsWith('/executions/exec-temp-1/approve')) return response(failure);
      if (url.endsWith('/workflows/WF-TEMP-RECOVERY')) return response(workflow);
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetch);

    const result = await approveExecution('exec-temp-1');

    expect(result.status).toBe('FAILED');
    expect(result.notification).toBe("Echec de l'action CLEAN_TEMP");
    expect(result.steps[0].result).toContain('Agent cleanup failed: permission denied');
  });

  it('uses the existing reject endpoint', async () => {
    const fetch = vi.fn(async (url) => {
      if (url.endsWith('/executions/exec-temp-1/reject')) {
        return response(execution('REJECTED'));
      }
      if (url.endsWith('/workflows/WF-TEMP-RECOVERY')) return response(workflow);
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetch);

    const result = await rejectExecution('exec-temp-1');

    expect(result.status).toBe('REJECTED');
    expect(fetch.mock.calls[0][0]).toContain('/api/executions/exec-temp-1/reject');
  });

  it('surfaces backend errors rather than fabricating a successful execution', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response({ detail: 'Execution is not awaiting approval.' }, 409)));

    await expect(approveExecution('exec-temp-1')).rejects.toMatchObject({
      message: 'Execution is not awaiting approval.',
      status: 409,
    });
  });

  it('supports pending approval and rejection in sample-data mode', async () => {
    config.useMocks = true;

    const pending = await createExecution({
      workflowId: workflow.workflow_id,
      incidentId: null,
    });
    const rejected = await rejectExecution(pending.id);

    expect(pending.status).toBe('PENDING_APPROVAL');
    expect(pending.incidentId).toBeNull();
    expect(rejected.status).toBe('REJECTED');
  });
});
