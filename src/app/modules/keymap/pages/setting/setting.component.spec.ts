import { SettingComponent } from './setting.component';
import { KeyboardService } from 'src/app/core/services/keyboard/keyboard.service';
import { of, Subject } from 'rxjs';

describe('Layer editor',()=>{
  let edit:SettingComponent, api:any, layer:Subject<any>, saved:Subject<any>, router:any;
  beforeEach(()=>{
    layer=new Subject();saved=new Subject();
    api=jasmine.createSpyObj('api',['getLayersLayout','updateLayersLayout','getMacros']);
    api.getLayersLayout.and.returnValue(layer);
    api.getMacros.and.returnValue(of({macros:[{name:'Paste',keycode:501}]}));
    api.updateLayersLayout.and.returnValue(saved);
    router=jasmine.createSpyObj('router',['navigate']);
    edit=new SettingComponent({params:of({id:'abc123'})} as any,null,api,router,new KeyboardService(),null,document);
    edit.ngOnInit();
  });
  it('does not submit the default template during a load',()=>{
    edit.saveLayer();expect(api.updateLayersLayout).not.toHaveBeenCalled();
    layer.error('offline');expect(edit.loadFailed).toBeTrue();
    expect(edit.ready).toBeFalse();
  });
  it('removes display fields, preserves colors and retains a failed draft',()=>{
    layer.next({...edit.layer,name:'Test'});
    expect(edit.ready).toBeTrue();
    edit.saveLayer();edit.saveLayer();
    expect(api.updateLayersLayout).toHaveBeenCalledTimes(1);
    const payload=api.updateLayersLayout.calls.argsFor(0)[0];
    expect(payload.uuid).toBe('abc123');
    expect(payload.row0[0].key_code_name).toBeUndefined();
    expect(payload.row0[0].color).toBe('#000000');
    saved.error('offline');
    expect(edit.layer.name).toBe('Test');expect(edit.saveFailed).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
  });
  it('changes only the selected key and shows the assigned color',()=>{
    layer.next({...edit.layer});
    const key=edit.layer.row0[0];
    edit.pressDeepKey(edit.layer.row0,key,0);
    edit.pressKey('A',4,'KC_A');edit.KeyName='Test';edit.updateKeyName();
    expect(key.key_code).toBe(4);expect(key.name).toBe('Test');
    expect(edit.keyColor(key)).toBe(edit.layer.layer_color);
    key.color='#abc123';expect(edit.keyColor(key)).toBe('#abc123');
    edit.saveLayer();saved.next({});expect(router.navigate).toHaveBeenCalled();
  });
  it('maps knobs and gestures independently',()=>{
    layer.next({...edit.layer});
    edit.cambiarVisibilidad('knobs');
    edit.pressDeepFunctionKey('layer.left_encoder_map.cw');edit.pressKey('A',4,'KC_A');
    edit.cambiarVisibilidad('gestures');
    edit.pressDeepFunctionKey('layer.gesture_map.up');edit.pressKey('B',5,'KC_B');
    expect(edit.layer.left_encoder_map.cw).toBe(4);
    expect(edit.layer.gesture_map.up).toBe(5);
    expect(edit.layer.right_encoder_map.cw).toBe(0);
  });
});
