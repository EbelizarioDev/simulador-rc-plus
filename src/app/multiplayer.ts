import type { Viewer } from '../render/viewer';
import type { Field } from '../render/fields';
import type { AppFlight } from './flight';
import { names } from './field-panel';
import { PaintChoices, factoryColour, nearestPaint, paints, repaint, Traffic, type PilotInfo } from './traffic';
import { defaultZone, roomStart, runwayPosition, zoneNames, type Place, type StartPoint, type StartZone } from './start-points';
import { RaceClient, type RaceHooks, type RaceReport, type RaceState } from './race-client';
import { aircraftName, fittings, lostMask, modelName, roomAircraft, spanMm } from './room-aircraft';
import { lookOf } from './pilot-look';
import { stationSpot } from '../render/stations';
import { PLAYABLE_AIRCRAFT } from '../data/aircraft/registry';

const el = (id:string) => document.getElementById(id)!;
const input = (id:string) => el(id) as HTMLInputElement;
const FACTORY = 'De fábrica';
const messages = ['¡Despego!', 'Voy a aterrizar', 'Pista libre', '¡Buen vuelo!'];
interface Room {
  room:string; title:string; field:Field; listed:boolean; seat:number; pilots:PilotInfo[];
  race?:RaceState; serverNow?:number;
}
interface Listing extends Room { total:number }
/** What the page does around a room: lend a factory aircraft, give the pilot's back, and leave. */
interface RoomHost {
  /** The id of the aircraft on screen. */
  aircraft():string;
  /** How the pilot's figure looks, as `looks.mjs` writes it. */
  look():number;
  lend(aircraftId:string):void; giveBack():void; leave():void;
}
interface RaceHost { place(at:Place):void; hold():void; release():void }

class Failure extends Error {
  constructor(message:string, readonly status:number) { super(message); }
}
async function api<T>(data?: object): Promise<T> {
  try {
    const response = await fetch('/api/flight', {
      ...(data && {method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),
      cache:'no-store',signal:AbortSignal.timeout(6000),
    });
    const result = await response.json();
    if (!response.ok) throw new Failure(result.error,response.status);
    return result;
  } catch (error) {
    if (error instanceof Failure) throw error;
    throw new Failure('Sin conexión con el servidor. Vuelve a intentarlo.',0);
  }
}

export class Multiplayer {
  private lobby = el('lobbies');
  private enabled = !!document.querySelector('meta[name="flight-server"]');
  /** Undefined: the model's own scheme, untouched. */
  private color: number | undefined;
  private readonly choices = new PaintChoices();
  private model?: Viewer['airframe'];
  private room: Room | undefined;
  private token = '';
  private flying = false;
  private busy = false;
  private listing = false;
  private next = 0;
  private now = 0;
  private lastDraw = 0;
  private radio: number | null = null;
  private peers = new Map<number, Traffic>();
  private roster = '';
  /** The zone the pilot chose on each field. */
  private readonly zones: Partial<Record<Field,StartZone>> = {};
  private expired = false;
  private failureSince: number | undefined;
  private readonly raceClient: RaceClient;
  private serverOffset = 0;
  private raceBusy = false;

  constructor(private viewer: Viewer, private flight: AppFlight,
      private setup: (field:Field, aircraftId:string)=>void,
      private readonly host: RoomHost,
      raceHost?: RaceHost) {
    const hooks: RaceHooks = {
      place: raceHost?.place ?? (() => {}),
      hold: raceHost?.hold ?? (() => {}),
      release: raceHost?.release ?? (() => {}),
      report: (report) => this.reportRace(report),
    };
    this.raceClient = new RaceClient(viewer.scene, flight, hooks,
      () => viewer.fields.invalidateObstacles());
    for (const box of document.querySelectorAll<HTMLElement>('.paint')) this.fill(box);
    this.wear(this.choices.of(viewer.airframe));
    const raceButton = el('race-start') as HTMLButtonElement;
    el('room-start').onchange = () => {
      el('room-start').blur();
      if (this.room) this.zones[this.room.field] = input('room-start').value as StartZone;
      if (!this.flying) this.flight.reset();
    };
    raceButton.onclick = () => { raceButton.blur(); void this.startRace(); };
    if (!this.enabled) {
      el('online-mode').hidden = false;
      el('online-mode').onclick = () => { location.href = 'https://ranger-rc-plus.jokeybutterfly4.chatgpt.site/'; };
      return;
    }
    input('pilot-name').value = 'Piloto '+crypto.getRandomValues(new Uint16Array(1))[0]!%1000;
    input('pilot-name').onfocus = () => input('pilot-name').select();
    el('online-mode').hidden = false;
    el('online-mode').onclick = () => this.browse(true);
    const aircraft = el('room-aircraft') as HTMLSelectElement;
    aircraft.replaceChildren(...PLAYABLE_AIRCRAFT.map(entry => new Option(aircraftName(entry),entry.id)));
    aircraft.onchange = () => this.lend(aircraft.value);
    el('solo-mode').onclick = () => this.browse(false);
    el('new-room').onclick = () => {
      input('room-title').value = 'Vuelo de '+input('pilot-name').value.trim();
      input('room-field').value = this.viewer.fields.current;
      this.form('create-room');
      input('room-title').select();
    };
    input('room-field').onchange = () => this.preview(input('room-field').value);
    el('by-code').onclick = () => { this.form('join-room'); input('room-code').focus(); };
    el('refresh').onclick = () => void this.refresh();
    document.querySelectorAll<HTMLButtonElement>('.cancel').forEach(b => b.onclick = () => {
      this.form('');
      history.replaceState(null,'',location.pathname);
    });
    for (const id of ['create-room','join-room']) {
      el(id).onsubmit = e => {
        e.preventDefault();
        void this.enter(id === 'create-room' ? undefined : input('room-code').value.trim().toUpperCase());
      };
    }
    const code = location.hash.slice(1).toUpperCase();
    if (/^[A-Z2-9]{8}$/.test(code)) {
      this.browse(true);
      this.form('join-room');
      input('room-code').value = code;
    }
    el('invite').onclick = async () => {
      const link = location.href;
      try {
        await navigator.clipboard.writeText(link);
        el('invite').textContent = 'Enlace copiado';
        el('invite').onblur = () => el('invite').textContent = 'Copiar invitación';
      } catch {
        const field = input('invite-fallback');
        field.hidden = false;
        field.value = link;
        field.select();
      }
    };
    el('leave').onclick = () => {
      el('leave').blur();
      this.host.leave();
    };
    window.addEventListener('pagehide',()=>this.leave());
    el('squad').onclick = () => this.panel(el('squad-panel').hidden);
    messages.forEach((message,i)=>{
      const button = document.createElement('button');
      button.textContent = message;
      button.onclick = () => { this.radio = i; this.panel(false); };
      el('radio').append(button);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-onboarding-choice]').forEach(original=>{
      const button = document.createElement('button');
      button.append(original.querySelector('svg')!.cloneNode(true),
        original.querySelector('.onboarding__label')!.textContent!);
      button.onclick = () => {
        this.lobby.hidden = true;
        el('onboarding').inert = false;
        document.body.append(el('squad-panel'));
        this.panel(false);
        el('squad').hidden = el('radio').hidden = false;
        original.click();
        this.next = 0;
      };
      el('devices').append(button);
    });
  }

  get connected(): boolean { return !!this.room; }
  /** What the aircraft on screen wears, as an index of its picker, or its own scheme. */
  get paint(): number | undefined { return this.viewer.airframe.liveries ? this.choices.livery(this.viewer.airframe) : this.color; }
  get raceActive(): boolean { return this.raceClient.active; }
  get rewindBlocked(): boolean { return this.raceClient.blocksRewind; }
  get raceCountdown(): boolean { return this.raceClient.countdown; }

  /** Offer what the present model can wear: whole decorations by name, or the palette's colours. */
  private fill(box: HTMLElement): void {
    const { liveries } = this.viewer.airframe;
    // Named by what is on offer: two aircraft that both come in several decorations do not share them.
    const offer = liveries?.map(({ name }) => name).join('|') ?? 'colours';
    if (box.dataset.offer === offer) return;
    box.dataset.offer = offer;
    box.dataset.kind = liveries ? 'liveries' : 'colours';
    const caption = document.createElement('div');
    caption.textContent = liveries ? 'Decoración' : 'Color del Ranger';
    caption.append(document.createElement('strong'));
    box.replaceChildren(caption);
    const swatch = (name:string,index:number|undefined) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.title = name;
      button.setAttribute('aria-label',name);
      button.onclick = () => { this.choices.choose(this.viewer.airframe,index); this.wear(index); button.blur(); };
      box.append(button);
      return button;
    };
    if (liveries) {
      liveries.forEach(({name,swatch:[first,second]},i) =>
        swatch(name,i || undefined).style.setProperty('--paint',`linear-gradient(135deg,${first} 50%,${second} 50%)`));
      return;
    }
    // A room gives each pilot one of the palette's colours, so its picker has no factory scheme.
    if (box.id !== 'ranger-paint') swatch(FACTORY,undefined).className = 'factory';
    paints.forEach(([name,hex],i)=>swatch(name,i).style.setProperty('--paint',hex));
  }

  /** Called after each fixed physics step so the race sees every sample. */
  observeRace(): void { this.raceClient.observe(); }

  private browse(on:boolean): void {
    if (this.busy || this.connected) return;
    // A room flies the factory version, so the lobby shows it from the start.
    if (on) this.lend(this.host.aircraft());
    else this.host.giveBack();
    this.lobby.hidden = !on;
    el('onboarding').inert = on;
    if (!on) document.querySelector<HTMLButtonElement>('[data-onboarding-choice]')!.focus();
    this.next = 0;
  }

  /** Fly the factory version of an aircraft in the next room. It can change until the pilot enters one. */
  private lend(aircraftId:string): void {
    this.host.lend(aircraftId);
    input('room-aircraft').value = aircraftId;
    const entry = roomAircraft(aircraftId);
    el('lobby-name').textContent = modelName(entry);
    el('lobby-size').textContent = spanMm(entry)+' mm';
  }

  private form(id:string): void {
    el('options').hidden = el('directory-list').hidden = !!id;
    el('join-room').hidden = id !== 'join-room';
    el('create-room').hidden = id !== 'create-room';
    el('network-error').textContent = '';
  }

  private preview(field:string): void {
    input('field-site').value = field;
    input('field-site').dispatchEvent(new Event('change'));
  }

  private panel(open:boolean): void {
    el('squad-panel').hidden = !open;
    el('squad').setAttribute('aria-expanded',String(open));
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  /** Paint the present model and mark the colour in every picker. A room can hand out another one. */
  private wear(color:number|undefined): void {
    this.color = color;
    this.model = this.viewer.airframe;
    const { liveries } = this.model;
    if (liveries) {
      // The room's colour is for the label and the map. The decoration is the pilot's own.
      const livery = this.choices.livery(this.model);
      this.model.setLivery?.(livery);
      for (const box of document.querySelectorAll<HTMLElement>('.paint')) {
        this.fill(box);
        box.hidden = this.connected && box.id !== 'ranger-paint';
        box.querySelector('strong')!.textContent = liveries[livery]!.name;
        box.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===livery)));
      }
      return;
    }
    for (const box of document.querySelectorAll<HTMLElement>('.paint')) {
      this.fill(box);
      const lobby = box.id === 'ranger-paint';
      const name = color === undefined && !lobby ? FACTORY : paints[color ?? nearestPaint(this.viewer.airframe)]![0];
      box.querySelector('strong')!.textContent = name;
      box.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.title===name)));
    }
    const accent = factoryColour(this.model);
    document.querySelectorAll<HTMLElement>('.paint .factory').forEach(b=>b.style.setProperty('--paint',accent ?? ''));
    repaint(this.model,color);
    // The others fly their own scheme: the room still gives the pilot a colour, for his label and the map.
    el('ranger-paint').hidden = accent === undefined;
    el('solo-paint').hidden = el('menu-paint').hidden =
      this.connected || accent === undefined;
  }

  private async refresh(): Promise<void> {
    if (this.listing) return;
    this.listing = true;
    this.next = this.now+4500;
    try {
      const list = await api<Listing[]>();
      const rooms = el('rooms');
      if (rooms.dataset.list === JSON.stringify(list) && list.length) return;
      rooms.dataset.list = JSON.stringify(list);
      if (!list.length) {
        rooms.textContent = 'Aún no hay salas. Crea la primera e invita a tus amigos.';
        return;
      }
      rooms.replaceChildren(...list.map(item=>{
        const button = document.createElement('button');
        const title = document.createElement('strong');
        title.textContent = item.title;
        const count = document.createElement('span');
        count.textContent = item.total+'/8 · '+(item.total<8?'Unirme':'Llena');
        button.append(title,count,names[item.field]);
        button.disabled = item.total>=8;
        button.onclick = () => void this.enter(item.room);
        return button;
      }));
    } catch (error) { delete el('rooms').dataset.list; el('rooms').textContent = (error as Error).message; }
    finally { this.listing = false; }
  }

  private async enter(code?:string): Promise<void> {
    if (this.busy || this.room) return;
    this.busy = true;
    el('directory').inert = true;
    el('network-error').textContent = 'Conectando…';
    try {
      const sentAt = this.now;
      const color = this.color ?? nearestPaint(this.viewer.airframe);
      const room = await api<Room & {token:string}>({
        action: code === undefined ? 'create' : 'join', room:code,
        color, aircraft:this.host.aircraft(), look:this.host.look(), name:input('pilot-name').value.trim(), title:input('room-title').value.trim(),
        field:input('room-field').value, listed:input('listed').checked,
      });
      this.applyServerTime(room.serverNow, sentAt);
      this.room = room;
      this.token = room.token;
      history.replaceState(null,'','#'+room.room);
      const me = room.pilots.find(p=>p.seat===room.seat)!;
      const paint = paints[me.color]![0].toLowerCase();
      const notice = factoryColour(this.viewer.airframe) === undefined ? 'Tu color en la sala es '+paint+'.'
        : color !== me.color ? 'Tu color estaba ocupado. Vuelas en '+paint+'.' : '';
      this.zoneNames(room.field);
      this.setup(room.field,roomAircraft(me.aircraft).id);
      this.wear(me.color);
      el('network-error').textContent = '';
      el('directory').hidden = el('solo-mode').hidden = true;
      el('ready').hidden = el('squad-panel').hidden = false;
      el('ready-panel').append(el('squad-panel'));
      el('room-name').textContent = room.title;
      el('room-info').textContent = names[room.field]+' · '+(room.listed?'Pública':'Privada');
      el('room-status').textContent = notice;
      el('invite-code').textContent = room.room;
      document.querySelector<HTMLElement>('[data-menu="lesson"]')!.hidden = true;
      this.receive(room);
      this.next = 0;
    } catch (error) { el('network-error').textContent = (error as Error).message; }
    finally { el('directory').inert = false; this.busy = false; }
  }

  /** This pilot's own station in the room, counted from 0. */
  get station(): number | undefined { return this.room && this.room.seat-1; }

  /** This pilot's place in the room, or nothing outside one. */
  startPoint(): StartPoint | undefined {
    const { room } = this;
    if (!room) return undefined;
    const others = room.pilots.flatMap(({seat,pose}) =>
      seat !== room.seat && pose && -pose[2]! < 3 ? [{north:pose[0]!,east:pose[1]!}] : []);
    return roomStart(room.field, input('room-start').value as StartZone, room.seat, others);
  }

  private zoneNames(field: Field): void {
    const names = zoneNames(field);
    for (const option of el('room-start').querySelectorAll('option')) option.textContent = names[option.value as StartZone];
    input('room-start').value = this.zones[field] ?? defaultZone(field);
  }

  private leave(): void {
    if (!this.room || !this.token) return;
    const data = JSON.stringify({action:'leave',room:this.room.room,token:this.token});
    navigator.sendBeacon('/api/flight',new Blob([data],{type:'application/json'}));
    this.token = '';
  }

  /** Leaves the room and restores the lobby without reloading the page. */
  exit(): void {
    if (!this.room) return;
    this.leave();
    this.token = '';
    this.room = undefined;
    this.expired = this.raceBusy = false;
    this.radio = null;
    this.roster = '';
    this.failureSince = undefined;
    this.flying = false;
    for (const peer of this.peers.values()) peer.dispose();
    this.peers.clear();
    this.crowd([]);
    this.raceClient.receive(undefined, {seat:0,place:runwayPosition(1),pilots:[]}, this.now + this.serverOffset);
    document.body.append(el('squad-panel'));
    this.panel(false);
    this.form('');
    for (const id of ['lobbies','ready','race-start','squad','radio','transmission']) el(id).hidden = true;
    for (const id of ['directory','solo-mode','devices','invite']) el(id).hidden = false;
    el('squad').textContent = 'Sala';
    el('roster').replaceChildren();
    el('room-status').textContent = el('network-error').textContent = '';
    delete el('room-status').dataset.retry;
    document.querySelector<HTMLElement>('[data-menu="lesson"]')!.hidden = false;
    history.replaceState(null,'',location.pathname);
    this.wear(this.choices.of(this.viewer.airframe));
  }

  private applyServerTime(serverNow: number | undefined, sentAt: number): void {
    if (typeof serverNow !== 'number') return;
    this.serverOffset = serverNow - (sentAt + this.now) / 2;
  }

  private async startRace(): Promise<void> {
    if (!this.room || !this.token || this.raceBusy) return;
    this.raceBusy = true;
    const sentAt = this.now;
    const token = this.token;
    try {
      const data = await api<Room>({action:'race-start',room:this.room.room,token});
      if (this.token !== token) return;
      this.applyServerTime(data.serverNow, sentAt);
      this.receive(data);
    } catch (error) {
      if (this.token === token) el('room-status').textContent = (error as Error).message;
    } finally { this.raceBusy = false; }
  }

  private async reportRace(report: RaceReport): Promise<void> {
    if (!this.room || !this.token) throw new Error('Sin sala');
    const sentAt = this.now;
    const token = this.token;
    const data = await api<Room>({
      action:'race-report', room:this.room.room, token, ...report,
    });
    if (this.token !== token) return;
    this.applyServerTime(data.serverNow, sentAt);
    this.receive(data);
  }

  handleKey(event:KeyboardEvent): boolean {
    if (!this.lobby.hidden) {
      if (event.key==='Escape' && !this.connected) {
        if (el('options').hidden) this.form('');
        else this.browse(false);
      }
      return true;
    }
    if (this.connected && event.key==='Escape') this.panel(false);
    return false;
  }

  tick(now:number, flying:boolean): void {
    this.now = now;
    if (this.model !== this.viewer.airframe) {
      this.wear(this.connected ? this.color : this.choices.of(this.viewer.airframe));
    }
    if (!this.enabled || this.expired) return;
    this.flying = flying;
    for (const peer of this.peers.values()) peer.show(flying);
    this.viewer.crew.on = flying && !!this.room;
    this.raceClient.tick(now, now + this.serverOffset);
    if (now < this.next || this.busy) return;
    if (this.room) void this.sync();
    else if (!this.lobby.hidden && !el('directory-list').hidden) void this.refresh();
  }

  private async sync(): Promise<void> {
    this.busy = true;
    const {position:p,attitude:q,velocity:v} = this.flight.state;
    const pose = this.flying ? [p.x,p.y,p.z,q.x,q.y,q.z,q.w,this.flight.controls.throttle,
      v.x,v.y,v.z,Number(this.flight.crashed),this.flight.generation,
      ...fittings(this.viewer.airframe,this.flight.state,this.choices.livery(this.viewer.airframe))] : null;
    const raceActive = this.room!.race?.status==='countdown' || this.room!.race?.status==='racing';
    this.next = this.now + (raceActive ? 250 : this.flying && this.room!.pilots.length>1 ? 160 : 900);
    const radio = this.radio;
    const sentAt = this.now;
    // A reply that lands after leaving must not put the pilot back in the room.
    const token = this.token;
    try {
      const data = await api<Room>({action:'sync',room:this.room!.room,token,pose,radio,
        ...(pose && {lost:lostMask(this.flight.damage.lost)})});
      if (this.token !== token) return;
      this.applyServerTime(data.serverNow, sentAt);
      if (this.radio===radio) this.radio = null;
      if (el('room-status').dataset.retry) {
        el('room-status').textContent = '';
        delete el('room-status').dataset.retry;
      }
      this.failureSince = undefined;
      this.receive(data);
    } catch (error) {
      if (this.token !== token) return;
      this.expired = error instanceof Failure && error.status===410;
      this.next = this.now+1200;
      el('room-status').dataset.retry = '1';
      el('room-status').textContent = this.expired ? 'Sesión terminada. Sal para volver a la lista.' : 'Reconectando…';
      el('squad').textContent = this.expired ? 'Sin sala' : 'Reconectando…';
      this.roster = '';
      this.failureSince ??= this.now;
      if (this.expired || this.now-this.failureSince>2500) {
        for (const peer of this.peers.values()) peer.dispose();
        this.peers.clear();
        this.crowd([]);
        el('roster').replaceChildren();
        el('transmission').hidden = true;
        if (this.expired) el('devices').hidden = el('invite').hidden = el('race-start').hidden = true;
      }
    } finally { this.busy = false; }
  }

  /** The others stand at their stations from the moment they are in the room, with or without an aircraft out. */
  private crowd(pilots: readonly PilotInfo[]): void {
    const { room } = this;
    this.viewer.crew.gather(room ? pilots.filter(({seat}) => seat !== room.seat).map(({seat,look}) =>
      ({seat, look:lookOf(look), spot:stationSpot(room.field,seat-1)})) : []);
  }

  private receive(room: Room): void {
    this.room = room;
    this.crowd(room.pilots);
    const raceButton = el('race-start') as HTMLButtonElement;
    raceButton.hidden = false;
    raceButton.disabled = room.race?.status==='countdown' || room.race?.status==='racing';
    this.raceClient.receive(room.race, {
      seat: room.seat, place: runwayPosition(room.seat), pilots: room.pilots,
    }, this.now + this.serverOffset);
    const roster = room.pilots.map(p=>[p.name,p.seat,p.color,!!p.pose,p.pose?.[11],p.radio,p.aircraft].join('/')).join('|');
    if (roster!==this.roster) {
      this.roster = roster;
      el('squad').textContent = 'Sala · '+room.pilots.length+'/8';
      el('roster').replaceChildren(...room.pilots.map(p=>{
        const row = document.createElement('div');
        row.style.setProperty('--paint',paints[p.color]![1]);
        const state = document.createElement('small');
        state.textContent = p.radio!==null ? messages[p.radio]! : !p.pose ? 'En sala' : p.pose[11] ? 'Impacto' : 'En campo';
        const who = document.createElement('span');
        const aircraft = document.createElement('em');
        aircraft.textContent = aircraftName(roomAircraft(p.aircraft));
        who.append('#'+p.seat+' '+p.name+(p.seat===room.seat?' (tú)':''),aircraft);
        row.append(who,state);
        return row;
      }));
      const traffic = room.pilots.filter(p=>p.radio!==null);
      el('transmission').hidden = !traffic.length;
      el('transmission').textContent = traffic.map(p=>'#'+p.seat+' '+p.name+' · '+messages[p.radio!]).join('   /   ');
    }
    for (const [seat,peer] of this.peers) {
      if (!room.pilots.some(p=>p.seat===seat && p.pose)) {
        peer.dispose();
        this.peers.delete(seat);
      }
    }
    for (const p of room.pilots) {
      if (!p.pose) continue;
      if (p.seat===room.seat) {
        if (p.pose[11]) this.flight.collide(p.pose);
        continue;
      }
      let peer = this.peers.get(p.seat);
      if (!peer) {
        peer = new Traffic(this.viewer,p.aircraft);
        this.peers.set(p.seat,peer);
      }
      peer.accept(p,this.now);
      peer.show(this.flying);
    }
  }

  draw(now:number): void {
    const dt = Math.min(.075,(now-this.lastDraw)/1000);
    this.lastDraw = now;
    if (!this.flying) return;
    for (const {seat} of this.room?.pilots ?? []) {
      const peer = this.peers.get(seat);
      peer?.draw(now,dt);
      this.viewer.crew.watch(seat,peer?.position);
    }
  }

  labels(): void {
    if (this.flying) for (const peer of this.peers.values()) peer.project();
  }
}
