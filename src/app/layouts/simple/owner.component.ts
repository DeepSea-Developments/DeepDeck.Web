import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';

export function inputName(id: number): string {
  if (id >= 1 && id <= 16) return 'Key ' + id + ' · row ' + Math.ceil(id / 4) + ', column ' + ((id - 1) % 4 + 1);
  if (id >= 17 && id <= 26) return (id < 22 ? 'Left' : 'Right') + ' knob · ' +
    ['clockwise', 'counterclockwise', 'press', 'hold', 'double press'][(id - 17) % 5];
  if (id >= 27 && id <= 32) return 'Gesture · ' + ['up', 'down', 'left', 'right', 'near', 'far'][id - 27];
  return 'Press a key, turn a knob or make a gesture';
}

@Component({
  selector: 'dd-owner',
  templateUrl: './owner.component.html',
  styleUrls: ['./owner.component.scss']
})
export class OwnerComponent implements OnInit, OnDestroy {
  info: any;
  expanded = false;
  remember = true;
  busy = false;
  message = '';
  error = '';
  preview: any;
  file: File;
  pending = '';
  eventName = inputName;
  seen = new Set<number>();
  private timer: any;
  private stopped = false;
  private refreshId = 0;
  async ngOnInit() { await this.refresh(); }
  ngOnDestroy() {
    this.stopped = true;
    clearTimeout(this.timer);
    if (this.info?.testing) this.request("test", {start: false}).catch(() => undefined);
  }

  private async request(path: string, body?: any, method = 'POST') {
    const response = await fetch('/api/' + path, {
      method: body === undefined ? 'GET' : method,
      body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
      cache: 'no-store', credentials: 'same-origin',
      signal: AbortSignal.timeout(8000)
    });
    if (response.status === 403) {
      if (path !== 'pair' && path !== 'health') await this.refresh();
      throw Error('Choose Edit code on the deck and enter the six digits here.');
    }
    if (!response.ok) throw Error('The deck declined that change. Check the profile and try again.');
    return response;
  }
  @HostListener('window:deck-access-denied')
  @HostListener('document:visibilitychange')
  recheckAccess() {
    if (this.info?.unlocked && !document.hidden && !this.stopped) return this.refresh();
  }

  async refresh() {
    const id = ++this.refreshId;
    clearTimeout(this.timer);
    try {
      const next = await (await this.request('health')).json();
      if (id !== this.refreshId || this.stopped) return;
      if (!next.unlocked) {
        this.expanded = false;
        this.pending = '';
        this.preview = this.file = null;
        this.seen.clear();
        if (this.info?.unlocked) this.message = 'Your session ended. Sign in again to continue.';
      }
      this.info = next;
      if (this.info.testing && this.info.event) this.seen.add(this.info.event & 63);
      this.error = '';
    } catch {
      if (id !== this.refreshId || this.stopped) return;
      // Preserve unsaved drafts through temporary network loss.
      this.error = 'Connection lost. Check the deck address and reconnect. A running input test ends after 60 seconds.';
    }
    if (!this.stopped && this.info && !this.error) {
      this.timer = setTimeout(() => this.refresh(), this.info.testing ? 250 : 30000);
    }
  }
  async perform(fn: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.message = '';
    try { await fn(); }
    catch (e) { this.message = e.message || 'Request failed. Check the deck before trying again.'; }
    finally { this.busy = false; }
  }
  async unlock(code: string) {
    await this.perform(async () => {
      if (!/^[1-9][0-9]{5}$/.test(code)) throw Error('Enter all six digits shown on the deck.');
      await this.request('pair', {code: Number(code), remember: this.remember});
      await this.refresh();
      if (!this.info?.unlocked) throw Error('Could not sign in. Allow cookies for this deck and try a new Edit code.');
      this.expanded = false;
    });
  }
  async stop() {
    await this.request('test', {start: false});
    await this.refresh();
  }
  async toggleTest() {
    await this.perform(async () => {
      if (this.info.testing) return this.stop();
      this.seen.clear();
      await this.request('test', {start: true});
      await this.refresh();
    });
  }
  async lock() {
    await this.perform(async () => {
      await this.request('lock', {});
      this.info = null;
      this.expanded = false;
      this.seen.clear();
      this.file = null;
      this.pending = '';
      this.preview = null;
      await this.refresh();
    });
  }
  async backup() {
    await this.perform(async () => {
      const data = await (await this.request('profile')).blob();
      if (data.size !== this.info.profileBytes) throw Error('Incomplete backup. Please try again.');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(data);
      link.download = 'DeepDeck-r' + this.info.revision + '.ddp';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      this.message = 'Backup downloaded. Store it privately with your other profiles.';
    });
  }
  async inspect(file: File) {
    this.pending = '';
    this.preview = null;
    if (!file) return;
    await this.perform(async () => {
      if (file.size !== this.info.profileBytes && file.size !== 4228) throw Error('Choose a compatible DeepDeck .ddp file.');
      this.preview = await (await this.request('profile', file)).json();
      this.file = file;
      this.pending = 'import';
    });
  }
  async confirm() {
    await this.perform(async () => {
      if (this.pending === 'import') await this.request('profile', this.file, 'PUT');
      else if (this.pending === 'reset') await this.request('layers/restore', {confirm: true}, 'PUT');
      else if (this.pending === 'undo') await this.request('undo', {});
      else return;
      location.reload();
    });
  }
}
