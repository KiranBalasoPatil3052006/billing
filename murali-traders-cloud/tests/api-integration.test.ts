import { describe, it, expect } from 'vitest';
import { GET as getStatus } from '../app/api/desktop/status/route';
import { POST as postTrial } from '../app/api/desktop/trial/route';
import { POST as postActivate } from '../app/api/desktop/activate/route';
import { POST as postValidate } from '../app/api/desktop/validate/route';
import { POST as postHeartbeat } from '../app/api/desktop/heartbeat/route';
import { POST as postDeactivate } from '../app/api/desktop/deactivate/route';
import { NextRequest } from 'next/server';

function createMockRequest(url: string, body?: any): NextRequest {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': '203.0.113.195',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!hasTestDatabase)('Desktop Telemetry & Authorization API Suite', () => {
  const testFingerprint = `DEV-FP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  let testTrialLicenseKey = '';
  let testDeviceId = '';

  it('GET /api/desktop/status should return health status without exposing secrets', async () => {
    const res = await getStatus();
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.status).toBe('ONLINE');
    expect(json.service).toContain('Murali Traders Cloud');
    expect(json.DATABASE_URL).toBeUndefined();
    expect(json.AUTH_SECRET).toBeUndefined();
  });

  it('POST /api/desktop/trial should register 10-day trial for new device fingerprint', async () => {
    const req = createMockRequest('/api/desktop/trial', {
      deviceFingerprint: testFingerprint,
      deviceName: 'Integration Test PC',
      osName: 'Windows',
      osVersion: '11',
      appVersion: '1.0.0',
      customerName: 'Trial Test User',
      companyName: 'Trial Test Enterprise',
      email: `trial_${Date.now()}@muralitraders.com`,
    });

    const res = await postTrial(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.status).toBe('ACTIVE');
    expect(json.licenseType).toBe('TRIAL');
    expect(json.licenseKey).toMatch(/^MT-[2-9A-Z]{4}/);
    expect(json.remainingDays).toBe(10);

    testTrialLicenseKey = json.licenseKey;
    testDeviceId = json.deviceId;
  });

  it('POST /api/desktop/trial duplicate request should return existing trial without creating duplicate account', async () => {
    const req = createMockRequest('/api/desktop/trial', {
      deviceFingerprint: testFingerprint,
      deviceName: 'Integration Test PC',
    });

    const res = await postTrial(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.licenseKey).toBe(testTrialLicenseKey);
  });

  it('POST /api/desktop/validate should validate registered trial device', async () => {
    const req = createMockRequest('/api/desktop/validate', {
      licenseKey: testTrialLicenseKey,
      deviceFingerprint: testFingerprint,
      appVersion: '1.0.0',
    });

    const res = await postValidate(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.valid).toBe(true);
    expect(json.status).toBe('ACTIVE');
  });

  it('POST /api/desktop/heartbeat should update last_seen_at & IP telemetry', async () => {
    const req = createMockRequest('/api/desktop/heartbeat', {
      licenseKey: testTrialLicenseKey,
      deviceFingerprint: testFingerprint,
      appVersion: '1.0.1',
    });

    const res = await postHeartbeat(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.status).toBe('ACTIVE');
  });

  it('POST /api/desktop/deactivate should release device hardware slot', async () => {
    const req = createMockRequest('/api/desktop/deactivate', {
      licenseKey: testTrialLicenseKey,
      deviceFingerprint: testFingerprint,
    });

    const res = await postDeactivate(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
  });
});
