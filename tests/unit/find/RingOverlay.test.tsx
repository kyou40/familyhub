import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import RingOverlay from '@/features/find/RingOverlay';
import { resetAlarmAudio } from '@/features/find/alarmAudio';
import type { DeviceFind } from '@/features/find/api';

const markFind = vi.fn().mockResolvedValue(undefined);
const reportLocation = vi.fn().mockResolvedValue(undefined);
vi.mock('@/features/find/api', () => ({
  markFind: (...a: unknown[]) => markFind(...a),
  reportLocation: (...a: unknown[]) => reportLocation(...a),
}));
vi.mock('@/features/location/api', () => ({
  currentPosition: () => Promise.resolve({ coords: { latitude: 3.1, longitude: 101.6, accuracy: 10 } }),
}));
vi.mock('@/features/family/api', () => ({
  useMembers: () => ({ data: [{ user_id: 'dad', display_name: 'Dad' }] }),
}));

class FakeAudio {
  state = 'running';
  currentTime = 0;
  destination = {};
  resume = vi.fn().mockResolvedValue(undefined);
  close = vi.fn().mockResolvedValue(undefined);
  createGain() {
    return { gain: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() };
  }
  createOscillator() {
    return { type: '', frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
  }
}

const find: DeviceFind = {
  id: 'f1', family_id: 'fam', device_id: 'd1', owner_id: 'me', requested_by: 'dad', created_at: new Date().toISOString(),
  rang_at: null, answered_at: null, lat: null, lng: null, accuracy_m: null, stopped_at: null,
};

describe('RingOverlay (DEC-29)', () => {
  beforeEach(() => {
    resetAlarmAudio();
    vi.stubGlobal('AudioContext', FakeAudio);
    markFind.mockClear();
    reportLocation.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('says who is looking, marks it ringing, sends the location and stops on request', async () => {
    const onStop = vi.fn();
    render(<RingOverlay find={find} endpoint="https://push/x" meId="me" onStop={onStop} />);
    expect(screen.getByRole('alertdialog', { name: 'Dad is looking for this device' })).toBeInTheDocument();
    expect(markFind).toHaveBeenCalledWith('https://push/x', false);
    await waitFor(() => expect(reportLocation).toHaveBeenCalled());
    expect(await screen.findByText('Dad can now see where this device is.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Stop ringing' }));
    expect(markFind).toHaveBeenCalledWith('https://push/x', true);
    expect(onStop).toHaveBeenCalled();
  });

  it('asks for a tap when the browser blocks sound', async () => {
    class Blocked extends FakeAudio {
      state = 'suspended';
    }
    resetAlarmAudio();
    vi.stubGlobal('AudioContext', Blocked);
    render(<RingOverlay find={find} endpoint="https://push/x" meId="me" onStop={vi.fn()} />);
    expect(await screen.findByText('Tap anywhere to ring loudly.')).toBeInTheDocument();
  });
});
