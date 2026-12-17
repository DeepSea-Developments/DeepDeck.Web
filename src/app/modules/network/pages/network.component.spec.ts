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
    d.loadLed();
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
  it('loads all Rainbow values, preserving zero intensity and saturation',()=>{
    api.getLed.and.returnValue(of({mode:3,speed:255,S:0,V:0,brightness:20}));
    d.loadLed();
    expect([d.rainbowSpeed,d.rainbowSaturation,d.rainbowIntensity,d.ledBrightness]).toEqual([1,0,0,20]);
  });
  it('coalesces Rainbow changes and inverts speed without changing global brightness',fakeAsync(()=>{
    d.rainbowSpeed=255;d.onRainbowChange('speed');
    d.rainbowIntensity=0;d.onRainbowChange('V');
    d.rainbowSaturation=99;d.onRainbowChange('S');
    tick(399);
    expect(api.saveLed).not.toHaveBeenCalled();
    expect(api.previewLed.calls.mostRecent().args[0]).toEqual({id:3,speed:1,V:0,S:99});
    tick(1);
    expect(api.saveLed).toHaveBeenCalledOnceWith({id:3,speed:1,V:0,S:99});
  }));
});
