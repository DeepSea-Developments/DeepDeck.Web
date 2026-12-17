import { NetworkComponent } from './network.component';
import { fakeAsync, tick } from '@angular/core/testing';
import {of, Subject, throwError} from 'rxjs';
describe('Device settings', ()=>{
  let d:NetworkComponent,api:any;
  beforeEach(()=>{
    api=jasmine.createSpyObj('api',['getLed','getProximity','saveLed','saveProximity','previewLed']);
    api.getLed.and.returnValue(of({brightness:0,mode:9,color:'#123456'}));
    api.getProximity.and.returnValue(of({supported:true,enabled:true,threshold:10,noise_floor:9}));
    api.saveLed.and.returnValue(of({}));api.saveProximity.and.returnValue(of({}));
    api.previewLed.and.returnValue(of({lightingQueued:true}));
    d=new NetworkComponent(null,api);
  });
  it('keeps zero brightness and saved mode',()=>{
    d.loadLed();expect(d.ledBrightness).toBe(0);
    expect(d.opcionSeleccionadaLed.id).toBe(9);expect(d.ledColor).toBe('#123456');
  });
  it('does not save a default mode before loading',()=>{
    spyOn(window,'alert');d.saveLed();expect(api.saveLed).not.toHaveBeenCalled();
    d.loadLed();d.saveLed();expect(api.saveLed).toHaveBeenCalledWith({id:9});
  });
  it('coalesces brightness changes',fakeAsync(()=>{
    d.ledBrightness=45;d.onBrightnessChange();tick(100);
    d.ledBrightness=33;d.onBrightnessChange();tick(201);
    expect(api.saveLed).toHaveBeenCalledOnceWith({brightness:33});
  }));
  it('does not overwrite the wake toggle on a delayed change',fakeAsync(()=>{
    d.proximity.threshold=8;expect(d.proximityTooSensitive()).toBeTrue();
    d.onProximityThresholdChange();d.proximity.threshold=16;d.onProximityThresholdChange();
    d.onProximityEnabledChange();tick(210);
    expect(api.saveProximity.calls.allArgs()).toEqual([[{enabled:false}],[{threshold:16}]]);
    expect(d.proximityTooSensitive()).toBeFalse();
  }));
  it('limits a continuous drag and commits the last color and solid mode once',fakeAsync(()=>{
    for(let i=0;i<60;i++){
      d.ledColor='#'+(0x123410+i).toString(16);
      d.onLedColorChange();
      tick(16);
    }
    expect(api.previewLed.calls.count()).toBeLessThanOrEqual(10);
    expect(api.saveLed).not.toHaveBeenCalled();
    tick(401);
    expect(api.saveLed).toHaveBeenCalledOnceWith({id:4,color:'#12344b'});
    expect(d.ledStatus).toContain('Saved');
  }));
  it('keeps only the latest values behind a slow preview and serializes Save',fakeAsync(()=>{
    const reply=new Subject();
    api.previewLed.and.returnValue(reply);
    api.getLed.and.returnValue(of({mode:4,brightness:10}));d.loadLed();
    d.ledColor='#111111';d.onLedColorChange();
    tick(150);
    d.ledColor='#222222';d.onLedColorChange();
    d.ledBrightness=16;d.onBrightnessChange();
    tick(600);
    expect(api.previewLed).toHaveBeenCalledTimes(1);
    expect(api.saveLed).not.toHaveBeenCalled();
    reply.next({});reply.complete();
    expect(api.saveLed).toHaveBeenCalledOnceWith({id:4,color:'#222222',brightness:16});
  }));
  it('stops preview traffic after rejection, retains the draft and allows an explicit retry',fakeAsync(()=>{
    d.opcionSeleccionadaLed={id:4};
    api.previewLed.and.returnValue(throwError({status:403}));
    api.saveLed.and.returnValues(throwError({status:403}),of({lightingQueued:true}));
    d.onLedColorChange();tick(150);
    d.ledColor='#345678';d.onLedColorChange();tick(410);
    expect(api.previewLed).toHaveBeenCalledTimes(1);
    expect(d.ledStatus).toContain('Sign in');
    d.saveLed();tick(500);
    expect(api.saveLed).toHaveBeenCalledTimes(2);
    expect(api.saveLed.calls.mostRecent().args[0]).toEqual({color:'#345678',id:4});
    expect(d.ledStatus).toContain('Saved');
  }));
  it('does not replay an obsolete preview after Save or a late initial load',fakeAsync(()=>{
    const late=new Subject();
    api.getLed.and.returnValue(late);
    d.loadLed();
    d.opcionSeleccionadaLed={id:4};
    d.onLedColorChange();
    d.ledColor='#121212';d.onLedColorChange();d.saveLed();
    late.next({color:'#333333',mode:3,brightness:88});
    tick(500);
    expect(api.previewLed).toHaveBeenCalledTimes(1);
    expect(api.saveLed).toHaveBeenCalledOnceWith({color:'#121212',id:4});
    expect(d.ledColor).toBe('#121212');
  }));
  it('keeps a newer color while a previous save finishes',fakeAsync(()=>{
    const previous=new Subject();
    api.saveLed.and.returnValues(previous,of({lightingQueued:true}));
    d.onLedColorChange();tick(410);
    d.ledColor='#010101';d.onLedColorChange();tick(500);
    previous.next({});previous.complete();
    expect(api.saveLed).toHaveBeenCalledTimes(2);
    expect(api.saveLed.calls.mostRecent().args[0]).toEqual({color:'#010101',id:4});
  }));
  it('presents 0–100 speed and saturation, without an intensity field',fakeAsync(()=>{
    api.getLed.and.returnValue(of({mode:3,speed:255,S:0,brightness:20}));
    d.loadLed();
    expect([d.ledSpeed,d.saturation,d.ledBrightness]).toEqual([0,0,20]);
    d.ledSpeed=100;d.onAnimationChange('speed');
    d.saturation=99;d.onAnimationChange('S');
    tick(399);
    expect(api.saveLed).not.toHaveBeenCalled();
    expect(api.previewLed.calls.mostRecent().args[0]).toEqual({id:3,speed:1,S:99});
    tick(1);
    expect(api.saveLed).toHaveBeenCalledOnceWith({id:3,speed:1,S:99});
  }));
  it('restores the settings for each effect and saves on selection', fakeAsync(()=>{
    api.getLed.and.returnValue(of({mode:3,speed:1,S:15,brightness:20,
      effects:[{mode:11,speed:255,brightness:0,color:'#121314'}]}));
    d.loadLed();d.selectEffect(11);
    expect([d.ledSpeed,d.ledBrightness,d.ledColor]).toEqual([0,0,'#121314']);
    tick(410);expect(api.saveLed).toHaveBeenCalledOnceWith({id:11});
    d.ledBrightness=33;d.onBrightnessChange();d.selectEffect(3);
    expect([d.ledSpeed,d.saturation,d.ledBrightness]).toEqual([100,15,20]);
    tick(410);d.selectEffect(11);expect(d.ledBrightness).toBe(33);tick(410);
    expect(api.saveLed.calls.argsFor(1)[0]).toEqual({id:11,brightness:33});
  }));
  it('keeps edits separate when changing effects during a pending preview',fakeAsync(()=>{
    const pending=new Subject();
    api.previewLed.and.returnValues(pending,of({}));
    d.loadLed();d.selectEffect(10);
    d.ledColor='#224466';d.onLedColorChange();d.selectEffect(12);tick(500);
    expect(api.saveLed).not.toHaveBeenCalled();
    pending.complete();
    expect(api.saveLed.calls.allArgs()).toEqual([[{id:10,color:'#224466'}],[{id:12}]]);
  }));
  it('offers color controls only where they affect the selected mode',()=>{
    expect(d.opcionesLeds.filter(e=>e.color).map(e=>e.id)).toEqual([4,12,1,10,11]);
    expect(d.opcionesLeds.filter(e=>e.saturation).map(e=>e.id)).toEqual([3,2,13]);
    expect(d.opcionesLeds.find(e=>e.id===14).speed).toBeTrue();
  });
  it('saves the pending effect when navigating to another editor tab',fakeAsync(()=>{
    d.loadLed();d.selectEffect(2);d.ngOnDestroy();tick(500);
    expect(api.saveLed).toHaveBeenCalledOnceWith({id:2});
  }));
});
