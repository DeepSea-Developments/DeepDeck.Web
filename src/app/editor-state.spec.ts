import { SidebarService } from './shared/services/sidebar.service';
import { ToggleSidebarComponent } from './layouts/toggle-sidebar/toggle-sidebar.component';
import { SimpleComponent } from './layouts/simple/simple.component';
import { ProgressBarService } from './core/components/progress-bar/progress-bar.service';
import { ProgressBarComponent } from './core/components/progress-bar/progress-bar.component';
import { ObjectByIDPipe } from './shared/pipes/object-by-id.pipe';
import { OwnerComponent } from './layouts/simple/owner.component';
import { NetworkComponent } from './modules/network/pages/network.component';
import { of, throwError } from 'rxjs';
import { fakeAsync, tick } from '@angular/core/testing';

describe('Editor navigation', () => {
  it('shares open state between the toolbar and the layout', () => {
    const sidebar = new SidebarService();
    const layout = new SimpleComponent(null, sidebar);
    const toggle = new ToggleSidebarComponent(sidebar);
    layout.ngOnInit();
    expect(layout.stateBar).toBeTrue();
    toggle.toggleSideNav();
    expect(layout.stateBar).toBeFalse();
    layout.toggleSideNav();
    expect(layout.stateBar).toBeTrue();
  });

  it('stops updating old progress indicators when the view is destroyed', () => {
    const progress = new ProgressBarService(null);
    const bar = new ProgressBarComponent(progress);
    bar.ngOnInit();
    expect(bar.visible).toBeFalse();
    progress.showBar();
    progress.setMode('buffer');
    progress.setValue(25);
    progress.setBufferValue(50);
    expect([bar.visible, bar.mode, bar.value, bar.bufferValue]).toEqual([true, 'buffer', 25, 50]);
    progress.hideBar();
    bar.ngOnDestroy();
    progress.showBar();
    progress.setValue(100);
    expect(bar.value).toBe(25);
    expect(bar.visible).toBeFalse();
  });

  it('leaves unknown mapping IDs readable while data loads', () => {
    const pipe = new ObjectByIDPipe();
    const items = [{id:'a', name:'A', label:'Alpha'}];
    expect(pipe.transform('',items)).toBe('');
    expect(pipe.transform('a',null)).toBe('a');
    expect(pipe.transform('x',items)).toBe('x');
    expect(pipe.transform('a',items)).toBe('A');
    expect(pipe.transform('a',items,'label')).toBe('Alpha');
  });
});

describe('Owner sessions', () => {
  let owner: OwnerComponent;
  beforeEach(() => owner = new OwnerComponent());
  afterEach(() => {owner.info = null; owner.ngOnDestroy();});
  it('unlocks, starts and ends a control test, then clears an import on lock', async () => {
    const paths = [];
    let testing = false, unlocked = false;
    spyOn(window,'fetch').and.callFake(async (url, options) => {
      paths.push(url);
      if (url === '/api/pair') unlocked = true;
      if (url === '/api/lock') unlocked = false;
      if (url === '/api/test') testing = JSON.parse(String(options.body)).start;
      return new Response(JSON.stringify({testing, unlocked, event: testing ? 17 : 0}));
    });
    await owner.ngOnInit();
    await owner.unlock('100200');
    expect(owner.info.unlocked).toBeTrue();
    await owner.toggleTest();
    expect(owner.seen.has(17)).toBeTrue();
    await owner.toggleTest();
    expect(owner.info.testing).toBeFalse();
    owner.pending = 'import';
    await owner.lock();
    expect(owner.info.unlocked).toBeFalse();
    expect(owner.pending).toBe('');
    expect(paths.filter(p => p === '/api/test').length).toBe(2);
  });

  it('does not offer a truncated backup as a download', async () => {
    spyOn(window,'fetch').and.resolveTo(new Response('short'));
    const link = spyOn(URL,'createObjectURL');
    owner.info = {profileBytes:4228};
    await owner.backup();
    expect(link).not.toHaveBeenCalled();
    expect(owner.message).toContain('Incomplete');
  });

  it('keeps rejected restore requests separate and does not retry on its own', async () => {
    const request = spyOn(window,'fetch').and.callFake(async () => new Response('', {status:400}));
    for (const action of ['reset','undo','import']) {
      owner.pending = action;
      owner.file = new File(['x'],'private.ddp');
      await owner.confirm();
      expect(owner.message).toContain('declined');
    }
    expect(request.calls.allArgs().map(args => args[0])).toEqual(['/api/layers/restore','/api/undo','/api/profile']);
    expect(request.calls.argsFor(0)[1].body).toBe('{"confirm":true}');
  });
});

describe('Wi-Fi settings and wake recovery', () => {
  let page: NetworkComponent, api: any;
  beforeEach(() => {
    api = jasmine.createSpyObj('api',['saveNetwork','getLed','saveLed','previewLed','getProximity','saveProximity','getCurrentConfigData','updateIP']);
    page = new NetworkComponent(null,api);
    spyOn(window,'alert');
  });
  it('checks UTF-8 byte limits and clears the password on acknowledgment', () => {
    api.saveNetwork.and.returnValue(of({saved:true}));
    page.network = {ssid:'á'.repeat(16),pass:'example1'};
    page.saveNetwork();
    page.network = {ssid:'example',pass:'short'};
    page.saveNetwork();
    expect(api.saveNetwork).not.toHaveBeenCalled();
    page.network.pass = 'example2';
    page.togglePasswordVisibility();
    expect(page.passwordVisible).toBeTrue();
    page.saveNetwork();
    expect(api.saveNetwork).toHaveBeenCalledTimes(1);
    expect(page.network.pass).toBe('');
  });
  it('keeps the color draft and reloads wake settings when writes fail', fakeAsync(() => {
    api.getLed.and.returnValue(of({mode:4,color:'#112233',brightness:9}));
    api.getProximity.and.returnValue(of({enabled:true,threshold:9}));
    api.previewLed.and.returnValue(throwError(() => 'offline'));
    api.saveLed.and.returnValue(throwError(() => 'offline'));
    api.saveProximity.and.returnValue(throwError(() => 'offline'));
    page.ledColor='#56789a';page.ledBrightness=25;
    page.onLedColorChange();
    page.onBrightnessChange();
    page.onProximityEnabledChange();
    page.onProximityThresholdChange();
    tick(410);
    expect(page.proximity.enabled).toBeTrue();
    expect(page.ledColor).toBe('#56789a');
    expect(page.ledBrightness).toBe(25);
    expect(page.ledStatus).toContain('unconfirmed');
    expect(api.getLed).not.toHaveBeenCalled();
    expect(api.getProximity).toHaveBeenCalledTimes(2);
  }));
  it('cancels queued writes when leaving the page', fakeAsync(() => {
    page.onBrightnessChange();
    page.onProximityThresholdChange();
    page.ngOnDestroy();
    tick(210);
    expect(api.saveLed).not.toHaveBeenCalled();
    expect(api.saveProximity).not.toHaveBeenCalled();
  }));
  it('loads the firmware, LED and wake state from the same configured device', () => {
    spyOn(page,'getLocalIPAddress').and.callFake(() => {page.ipAddress='192.168.4.1';});
    api.getCurrentConfigData.and.returnValue(of({FWVersion:'test'}));
    api.getLed.and.returnValue(of({mode:8}));
    api.getProximity.and.returnValue(of({enabled:false}));
    page.ngOnInit();
    expect(api.updateIP).toHaveBeenCalledWith('192.168.4.1');
    expect(page.network.FWVersion).toBe('test');
    expect(page.opcionSeleccionadaLed.id).toBe(8);
    expect(page.proximity.enabled).toBeFalse();
  });
});
