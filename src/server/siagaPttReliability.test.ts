import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

type PttTxState = 'IDLE' | 'REQUESTING' | 'TRANSMITTING' | 'STOPPING';

class PttStateMachineHarness {
  state: PttTxState = 'IDLE';
  holding = false;
  activeClientSessionId: string | null = null;
  micActive = false;
  sentStops: string[] = [];
  seenPackets = new Set<string>();

  press(clientSessionId: string): boolean {
    if (this.state !== 'IDLE') return false;
    this.holding = true;
    this.state = 'REQUESTING';
    this.activeClientSessionId = clientSessionId;
    return true;
  }

  release(): void {
    this.holding = false;
    if (this.state === 'IDLE' || this.state === 'STOPPING') return;
    this.state = 'STOPPING';
    this.micActive = false;
    if (this.activeClientSessionId) {
      this.sentStops.push(this.activeClientSessionId);
    }
    this.activeClientSessionId = null;
    this.state = 'IDLE';
  }

  onPttGranted(clientSessionId: string): boolean {
    if (
      this.state !== 'REQUESTING' ||
      !this.holding ||
      this.activeClientSessionId !== clientSessionId
    ) {
      this.sentStops.push(`stale:${clientSessionId}`);
      return false;
    }
    this.state = 'TRANSMITTING';
    this.micActive = true;
    return true;
  }

  acceptIncomingPacket(packetId: string, speakerUserId: string, myUserId: string): boolean {
    if (this.state !== 'IDLE') return false;
    if (speakerUserId === myUserId) return false;
    if (this.seenPackets.has(packetId)) return false;
    this.seenPackets.add(packetId);
    return true;
  }
}

describe('Walkie-Talkie PTT state machine & deduplication', () => {
  it('never activates mic when late ptt.granted arrives after button release', () => {
    const ptt = new PttStateMachineHarness();
    assert.equal(ptt.press('sess-1'), true);
    assert.equal(ptt.state, 'REQUESTING');

    ptt.release();
    assert.equal(ptt.state, 'IDLE');
    assert.equal(ptt.micActive, false);

    const openedMic = ptt.onPttGranted('sess-1');
    assert.equal(openedMic, false);
    assert.equal(ptt.micActive, false);
    assert.equal(ptt.state, 'IDLE');
    assert.ok(ptt.sentStops.includes('stale:sess-1'));
  });

  it('activates mic only when holding in REQUESTING state and matching session', () => {
    const ptt = new PttStateMachineHarness();
    ptt.press('sess-2');
    assert.equal(ptt.onPttGranted('wrong-session'), false);
    assert.equal(ptt.micActive, false);

    assert.equal(ptt.onPttGranted('sess-2'), true);
    assert.equal(ptt.state, 'TRANSMITTING');
    assert.equal(ptt.micActive, true);

    ptt.release();
    assert.equal(ptt.state, 'IDLE');
    assert.equal(ptt.micActive, false);
  });

  it('deduplicates audio packets and blocks self-echo & half-duplex playback during TX', () => {
    const ptt = new PttStateMachineHarness();
    assert.equal(ptt.acceptIncomingPacket('pkt-1', 'user-b', 'user-a'), true);
    assert.equal(ptt.acceptIncomingPacket('pkt-1', 'user-b', 'user-a'), false);
    assert.equal(ptt.acceptIncomingPacket('pkt-2', 'user-a', 'user-a'), false);

    ptt.press('sess-3');
    assert.equal(ptt.acceptIncomingPacket('pkt-3', 'user-b', 'user-a'), false);
    ptt.release();
    assert.equal(ptt.acceptIncomingPacket('pkt-3', 'user-b', 'user-a'), true);
  });

  it('soft-limiting capture gain boosts quiet speech without clipping beyond int16 bounds', () => {
    const quietSample = 0.12;
    const loudSample = 0.99;

    const process = (sample: number) => {
      const boosted = sample * 1.45;
      const limited = Math.abs(boosted) > 0.75 ? Math.tanh(boosted) * 0.96 : boosted;
      const clamped = Math.max(-1, Math.min(1, limited));
      return Math.round(clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff);
    };

    const quietOut = process(quietSample);
    const loudOut = process(loudSample);
    assert.ok(quietOut > Math.round(quietSample * 0x7fff));
    assert.ok(loudOut <= 32767 && loudOut > 25000);
  });
});
