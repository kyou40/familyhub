import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { addStrings } from '@/i18n';
import strings from '@/i18n/space.en.json';
import { SpaceContext, type SpaceValue } from '@/features/space/context';
import { SpaceButton } from '@/features/space/SpaceButton';
import { SpacePill } from '@/features/space/SpacePill';
import SpacePanel from '@/features/space/SpacePanel';
import type { SpaceMember } from '@/features/space/mesh';

addStrings(strings);

const m = (sid: string, name: string, extra: Partial<SpaceMember> = {}): SpaceMember => ({
  sid,
  userId: `u-${sid}`,
  name,
  color: 'sky',
  muted: false,
  camera: false,
  ...extra,
});

function space(over: Partial<SpaceValue> = {}): SpaceValue {
  return {
    members: [],
    mySid: null,
    ready: true,
    joining: false,
    muted: false,
    camera: null,
    error: null,
    speaking: new Set(),
    relay: true,
    panelOpen: false,
    setPanelOpen: vi.fn(),
    join: vi.fn().mockResolvedValue(undefined),
    leave: vi.fn(),
    toggleMute: vi.fn(),
    toggleCamera: vi.fn().mockResolvedValue(undefined),
    remoteStream: () => undefined,
    peerState: () => 'connected',
    ...over,
  };
}

const wrap = (value: SpaceValue, ui: ReactNode) =>
  render(<SpaceContext.Provider value={value}>{ui}</SpaceContext.Provider>);

describe('SpaceButton', () => {
  it('says how many people are in the family space and opens it', async () => {
    const v = space({ members: [m('a', 'Mum'), m('b', 'Gran')] });
    wrap(v, <SpaceButton />);
    await userEvent.click(screen.getByRole('button', { name: 'Family space, 2 people in it' }));
    expect(v.setPanelOpen).toHaveBeenCalledWith(true);
  });

  it('says when the space is empty', () => {
    wrap(space(), <SpaceButton />);
    expect(screen.getByRole('button', { name: 'Family space, nobody in it' })).toBeInTheDocument();
  });

  it('says you are in it once joined', () => {
    wrap(space({ mySid: 'a', members: [m('a', 'Mum'), m('b', 'Dad')] }), <SpaceButton />);
    expect(screen.getByRole('button', { name: "Family space, you're in it with 1 more" })).toBeInTheDocument();
  });
});

describe('SpacePill', () => {
  it('is hidden when not in the space', () => {
    wrap(space({ members: [m('b', 'Dad')] }), <SpacePill />);
    expect(screen.queryByRole('region', { name: 'Family space' })).not.toBeInTheDocument();
  });

  it('shows while in the space with the panel closed, to go back in or leave', async () => {
    const v = space({ mySid: 'a', members: [m('a', 'Mum'), m('b', 'Dad')] });
    wrap(v, <SpacePill />);
    expect(screen.getByText('In family space · 2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open family space' }));
    expect(v.setPanelOpen).toHaveBeenCalledWith(true);
    await userEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(v.leave).toHaveBeenCalled();
  });

  it('is hidden while the panel is open', () => {
    wrap(space({ mySid: 'a', panelOpen: true, members: [m('a', 'Mum')] }), <SpacePill />);
    expect(screen.queryByRole('region', { name: 'Family space' })).not.toBeInTheDocument();
  });
});

describe('SpacePanel', () => {
  it('says Connecting… until the connection to a member is up', () => {
    wrap(
      space({ panelOpen: true, mySid: 'a', members: [m('a', 'Mum'), m('b', 'Dad')], peerState: () => undefined }),
      <SpacePanel />,
    );
    expect(screen.getByText('Connecting…')).toBeInTheDocument();
  });

  it('lists who is here and joins', async () => {
    const v = space({ panelOpen: true, members: [m('b', 'Dad', { muted: true })] });
    wrap(v, <SpacePanel />);
    expect(screen.getByText('Dad')).toBeInTheDocument();
    expect(screen.getByLabelText('Muted')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(v.join).toHaveBeenCalled();
  });

  it('explains a blocked microphone in plain words', () => {
    wrap(space({ panelOpen: true, error: { key: 'denied', device: 'mic' } }), <SpacePanel />);
    expect(screen.getByRole('alert')).toHaveTextContent("FamilyHub isn't allowed to use your microphone.");
  });

  it('shows tiles with who is speaking and the call buttons once joined', async () => {
    const v = space({
      panelOpen: true,
      mySid: 'a',
      members: [m('a', 'Mum'), m('b', 'Dad')],
      speaking: new Set(['b']),
      muted: true,
    });
    wrap(v, <SpacePanel />);
    const tiles = screen.getAllByTestId('space-tile');
    expect(tiles.map((t) => t.dataset.name)).toEqual(['Mum', 'Dad']);
    expect(tiles[1]).toHaveAttribute('data-speaking', 'true');
    expect(screen.getByText('Mum (you)')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Unmute' }));
    expect(v.toggleMute).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Turn camera on' }));
    expect(v.toggleCamera).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(v.leave).toHaveBeenCalled();
  });

  it('explains why a call between networks may not connect when there is no relay', () => {
    wrap(
      space({
        panelOpen: true,
        mySid: 'a',
        relay: false,
        members: [m('a', 'Mum'), m('b', 'Dad'), m('c', 'Gran')],
        peerState: (sid) => (sid === 'b' ? 'failed' : 'connected'),
      }),
      <SpacePanel />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      "Couldn't connect to Dad. Some networks, such as mobile data and some routers, block direct calls",
    );
  });

  it('suggests rejoining when a call fails even with the relay', () => {
    wrap(
      space({ panelOpen: true, mySid: 'a', members: [m('a', 'Mum'), m('b', 'Dad')], peerState: () => 'failed' }),
      <SpacePanel />,
    );
    expect(screen.getByRole('status')).toHaveTextContent("Couldn't connect to Dad. Check you're both online");
  });

  it('says when a member could not be reached', () => {
    wrap(
      space({ panelOpen: true, mySid: 'a', members: [m('a', 'Mum'), m('b', 'Dad')], peerState: () => 'failed' }),
      <SpacePanel />,
    );
    expect(screen.getByText("Couldn't connect")).toBeInTheDocument();
  });
});
