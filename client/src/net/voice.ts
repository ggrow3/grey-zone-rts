// Voice chat between the players of a match. The sound goes from browser to browser (WebRTC); the game server
// only passes the handshake messages along (hub method SendSignal, event Signal: see docs/PROTOCOL.md).
//
// One connection per other player. Of each pair, the player whose name sorts first makes the offer, so the two
// never offer at once. Each connection carries one audio line in both directions from the start; turning the
// microphone on or off only swaps the track on that line, so nothing is renegotiated.
import { reactive } from 'vue';

export interface VoicePeer {
  name: string;
  team: number;
  /** 'connecting' until sound can flow, then 'connected'; 'failed' when no route between the two browsers was found */
  state: 'connecting' | 'connected' | 'failed';
  /** this player is making sound right now */
  speaking: boolean;
  /** the local player has silenced this player */
  muted: boolean;
}

export interface VoiceState {
  /** the browser can do voice at all */
  supported: boolean;
  /** the local microphone is open */
  micOn: boolean;
  /** who hears the local microphone: only the same side, or everyone in the match */
  talkTo: 'team' | 'all';
  /** the local player is making sound right now */
  speaking: boolean;
  error: string;
  peers: VoicePeer[];
}

type Signal = { hello?: true; description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };

interface Link {
  peer: VoicePeer;
  pc: RTCPeerConnection;
  sender: RTCRtpSender | null;
  audio: HTMLAudioElement;
  /** candidates that arrived before the remote description */
  early: RTCIceCandidateInit[];
  meter?: { analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> };
}

// Public STUN servers tell each browser its own public address. No sound passes through them.
const ICE: RTCConfiguration = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }],
};
/** the signal level (root mean square, out of 128) above which a player counts as speaking: about -30 dB */
const SPEAKING_LEVEL = 4;

export class Voice {
  state: VoiceState = reactive({
    supported: typeof RTCPeerConnection !== 'undefined' && !!navigator.mediaDevices,
    micOn: false,
    talkTo: 'team',
    speaking: false,
    error: '',
    peers: [],
  });
  private links = new Map<string, Link>();
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private localMeter: { analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> } | null = null;
  private timer = 0;
  private closed = false;

  /**
   * @param me the local player's name and side
   * @param others every other player of the match
   * @param send passes one handshake message to another player through the game server
   */
  constructor(
    private me: { name: string; team: number },
    others: { name: string; team: number }[],
    private send: (to: string, payload: string) => void
  ) {
    // with someone on my side, speak to my side by default; alone on it, to everyone
    this.state.talkTo = others.some(o => o.team === me.team) ? 'team' : 'all';
    if (!this.state.supported) return;
    for (const o of others) {
      this.state.peers.push({ name: o.name, team: o.team, state: 'connecting', speaking: false, muted: false });
      this.open(o.name);
      // tell the other player this one is ready: whoever makes the offer starts on hearing it
      this.signal(o.name, { hello: true });
    }
    this.timer = window.setInterval(() => this.measure(), 200);
  }

  private peer(name: string) {
    return this.state.peers.find(p => p.name === name)!;
  }
  private offers(to: string) {
    return this.me.name < to;
  }
  private signal(to: string, s: Signal) {
    this.send(to, JSON.stringify(s));
  }

  /** a fresh connection to one player, replacing any earlier one */
  private open(name: string): Link {
    this.links.get(name)?.pc.close();
    const peer = this.peer(name);
    peer.state = 'connecting';
    const pc = new RTCPeerConnection(ICE);
    const audio = this.links.get(name)?.audio ?? new Audio();
    audio.autoplay = true;
    audio.muted = peer.muted;
    const link: Link = { peer, pc, sender: null, audio, early: [] };
    this.links.set(name, link);
    pc.onicecandidate = e => {
      if (e.candidate) this.signal(name, { candidate: e.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (this.links.get(name) !== link) return;
      const s = pc.connectionState;
      peer.state = s === 'connected' ? 'connected' : s === 'failed' ? 'failed' : 'connecting';
    };
    pc.ontrack = e => {
      const remote = e.streams[0] ?? new MediaStream([e.track]);
      audio.srcObject = remote;
      audio.play().catch(() => {});
      this.listenTo(link, remote);
    };
    if (this.offers(name)) {
      link.sender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
      this.route(link);
      this.offer(link, name);
    }
    return link;
  }

  private async offer(link: Link, name: string) {
    try {
      await link.pc.setLocalDescription(await link.pc.createOffer());
      this.signal(name, { description: link.pc.localDescription!.toJSON() });
    } catch (e) {
      this.fail(link, e);
    }
  }
  private fail(link: Link, e: unknown) {
    console.warn('voice', link.peer.name, e);
    link.peer.state = 'failed';
  }

  /** a handshake message from another player, passed on by the game server */
  async receive(from: string, payload: string) {
    if (this.closed || !this.state.supported || !this.state.peers.some(p => p.name === from)) return;
    let s: Signal;
    try {
      s = JSON.parse(payload) as Signal;
    } catch {
      return;
    }
    let link = this.links.get(from)!;
    try {
      if (s.hello) {
        // the other player has just arrived (or come back): the one who offers starts again from nothing
        if (this.offers(from) && link.pc.connectionState !== 'connected') this.open(from);
      } else if (s.description?.type === 'offer') {
        if (this.offers(from)) return; // never both ways
        if (link.pc.signalingState !== 'stable' || link.pc.remoteDescription) link = this.open(from);
        await link.pc.setRemoteDescription(s.description);
        const t = link.pc.getTransceivers()[0];
        t.direction = 'sendrecv';
        link.sender = t.sender;
        await this.route(link);
        await link.pc.setLocalDescription(await link.pc.createAnswer());
        this.signal(from, { description: link.pc.localDescription!.toJSON() });
        await this.drain(link);
      } else if (s.description?.type === 'answer') {
        if (link.pc.signalingState !== 'have-local-offer') return;
        await link.pc.setRemoteDescription(s.description);
        await this.drain(link);
      } else if (s.candidate) {
        if (link.pc.remoteDescription) await link.pc.addIceCandidate(s.candidate);
        else link.early.push(s.candidate);
      }
    } catch (e) {
      this.fail(link, e);
    }
  }
  private async drain(link: Link) {
    for (const c of link.early.splice(0)) await link.pc.addIceCandidate(c);
  }

  /** put the microphone on a connection, or take it off, by who may hear it */
  private async route(link: Link) {
    if (!link.sender) return;
    const track = this.stream?.getAudioTracks()[0] ?? null;
    const hears = this.state.micOn && (this.state.talkTo === 'all' || link.peer.team === this.me.team);
    await link.sender.replaceTrack(hears ? track : null).catch(e => console.warn('voice route', e));
  }
  private routeAll() {
    for (const link of this.links.values()) this.route(link);
  }

  /**
   * Open the microphone. The browser asks the player for permission the first time.
   * @param stream a ready stream to use in place of the microphone (for tests)
   */
  async micOn(stream?: MediaStream) {
    if (!this.state.supported || this.closed) return;
    this.state.error = '';
    try {
      if (!this.stream)
        this.stream =
          stream ??
          (await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          }));
    } catch (e) {
      const name = (e as DOMException).name;
      this.state.error =
        name === 'NotAllowedError'
          ? 'The browser refused the microphone. Allow it for this site and try again.'
          : name === 'NotFoundError'
            ? 'No microphone was found.'
            : 'The microphone could not be opened: ' + (e as Error).message;
      return;
    }
    if (this.closed) return this.stopStream();
    this.state.micOn = true;
    this.localMeter = this.meterFor(this.stream);
    this.routeAll();
  }
  micOff() {
    this.state.micOn = false;
    this.state.speaking = false;
    this.routeAll();
    this.stopStream();
  }
  toggleMic() {
    return this.state.micOn ? this.micOff() : this.micOn();
  }
  setTalkTo(to: 'team' | 'all') {
    this.state.talkTo = to;
    this.routeAll();
  }
  /** silence one player, or hear them again; it changes nothing for anyone else */
  setMuted(name: string, muted: boolean) {
    const link = this.links.get(name);
    if (!link) return;
    link.peer.muted = muted;
    link.audio.muted = muted;
  }

  private stopStream() {
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.localMeter = null;
  }

  // ---- who is speaking
  private meterFor(stream: MediaStream) {
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 256;
      this.ctx.createMediaStreamSource(stream).connect(analyser);
      return { analyser, data: new Uint8Array(analyser.fftSize) };
    } catch {
      return null!;
    }
  }
  private listenTo(link: Link, stream: MediaStream) {
    link.meter = this.meterFor(stream) ?? undefined;
  }
  private static level(m: { analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> }) {
    // the wave itself, centred on 128: its root mean square is how loud it is, whatever its pitch
    m.analyser.getByteTimeDomainData(m.data);
    let sum = 0;
    for (const v of m.data) sum += (v - 128) * (v - 128);
    return Math.sqrt(sum / m.data.length);
  }
  private measure() {
    this.state.speaking = !!this.localMeter && this.state.micOn && Voice.level(this.localMeter) > SPEAKING_LEVEL;
    for (const link of this.links.values())
      link.peer.speaking = !!link.meter && link.peer.state === 'connected' && Voice.level(link.meter) > SPEAKING_LEVEL;
  }

  /** a player has left the match */
  drop(name: string) {
    const link = this.links.get(name);
    if (!link) return;
    link.pc.close();
    link.audio.srcObject = null;
    this.links.delete(name);
    this.state.peers = this.state.peers.filter(p => p.name !== name);
  }

  close() {
    this.closed = true;
    window.clearInterval(this.timer);
    for (const name of [...this.links.keys()]) this.drop(name);
    this.stopStream();
    this.state.micOn = false;
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
