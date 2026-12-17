import { NetworkComponent } from './network.component';
import { fakeAsync, tick } from '@angular/core/testing';
import {of} from 'rxjs';
describe('Device settings', ()=>{
  let d:NetworkComponent,api:any;
  beforeEach(()=>{
    api=jasmine.createSpyObj('api',['getLed','getProximity','saveLed','saveProximity']);
    api.getLed.and.returnValue(of({brightness:0,mode:9,color:'#123456'}));
    api.getProximity.and.returnValue(of({supported:true,enabled:true,threshold:10,noise_floor:9}));
    api.saveLed.and.returnValue(of({}));api.saveProximity.and.returnValue(of({}));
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
});
