import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ApiService } from './api.service';

describe('Deck API', () => {
  let api:ApiService, http:HttpTestingController;
  beforeEach(()=>{
    TestBed.configureTestingModule({imports:[HttpClientTestingModule, RouterTestingModule]});
    api=TestBed.inject(ApiService);http=TestBed.inject(HttpTestingController);
    api.updateIP('192.168.1.2');
  });
  afterEach(()=>http.verify());
  it('does not drop a zero brightness or mode',()=>{
    api.saveLed({brightness:0,id:0}).subscribe();
    const r=http.expectOne('http://192.168.1.2/api/led');
    expect(JSON.parse(r.request.body)).toEqual({brightness:0,mode:0});r.flush({});
  });
  it('only sends changed proximity fields',()=>{
    api.saveProximity({enabled:false}).subscribe();
    const r=http.expectOne('http://192.168.1.2/api/proximity');
    expect(JSON.parse(r.request.body)).toEqual({enabled:false});r.flush({});
  });
  it('does not repeat failed writes',()=>{
    spyOn(window,'alert');
    api.updateMacro({name:'Example'}).subscribe({error:()=>{}});
    http.expectOne('http://192.168.1.2/api/macros').flush('offline',{status:503,statusText:'Offline'});
  });
  it('rejects incomplete layers before sending',()=>{
    spyOn(window,'alert');
    api.updateLayersLayout({name:'X'}).subscribe({error:()=>{}});
    http.expectNone('http://192.168.1.2/api/layers');
  });
  it('fetches the selected ID',()=>{
    api.getLayersLayout('abc123').subscribe();
    http.expectOne('http://192.168.1.2/api/layers?uuid=abc123').flush({});
  });
  it('previews solid color separately from persistent lighting writes',()=>{
    api.previewLed({id:4,color:'#123456',brightness:0}).subscribe();
    const req=http.expectOne('http://192.168.1.2/api/led/preview');
    expect(req.request.method).toBe('POST');
    expect(JSON.parse(req.request.body)).toEqual({mode:4,color:'#123456',brightness:0});
    req.flush({saved:false,lightingQueued:true});
    http.expectNone('http://192.168.1.2/api/led');
  });
  it('preserves partial Rainbow changes and zero saturation',()=>{
    api.previewLed({id:3,speed:255,S:0,V:32}).subscribe();
    const req=http.expectOne('http://192.168.1.2/api/led/preview');
    expect(JSON.parse(req.request.body)).toEqual({mode:3,speed:255,S:0,V:32});
    req.flush({saved:false,lightingQueued:true});
  });
});
