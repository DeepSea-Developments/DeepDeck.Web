import { MacrosComponent } from './macros.component';
import { Subject, of } from 'rxjs';

describe('Editing a macro', () => {
  let m: MacrosComponent, api: any, save: Subject<any>;
  beforeEach(() => {
    const keyboard: any = {getKeyListMacro:()=>[], getKeyListMacroSelection:()=>[],
      GetKeyNameByKeyCode:String, GetKeyShortNameByKeyCode:String};
    save = new Subject();
    api = jasmine.createSpyObj('api',['getMacros','updateMacro']);
    api.getMacros.and.returnValue(of({macros:[{keycode:500,name:'Copy',key:[224,6]}]}));
    api.updateMacro.and.returnValue(save);
    m = new MacrosComponent(keyboard,null,api,null);
    m.ngOnInit();
    m.pressMacroKey(0);
  });
  it('removes the last real key without changing saved data', () => {
    m.removeMacro(1);
    expect(m.macroKeys).toEqual([224]);
    expect(m.deepdeckMacros[0].key).toEqual([224,6]);
    m.removeMacro(0);
    expect(m.macroKeys).toEqual([]);
  });
  it('loads legacy arrays without the terminal marker', () => {
    m.deepdeckMacros[0].key=[4,0];m.pressMacroKey(0);
    expect(m.macroKeys).toEqual([4]);
  });
  it('inserts at the end and moves labels with keys', () => {
    m.addMacro(['A','a',4]);m.move(2,-1);
    expect(m.macroKeys).toEqual([224,4,6]);
    expect(m.macroKeysAux[1][1]).toBe('a');
  });
  it('rejects invalid usages and enforces 12 keys', () => {
    m.addMacro(['X','x',401]);expect(m.macroKeys.length).toBe(2);
    for(let i=0;i<15;i++)m.addMacro(['A','a',4]);
    expect(m.macroKeys.length).toBe(12);
  });
  it('publishes only an acknowledged save and blocks double submits', () => {
    m.macroName='Copy12345';m.saveMacro();m.saveMacro();
    expect(api.updateMacro).toHaveBeenCalledTimes(1);
    expect(m.deepdeckMacros[0].name).toBe('Copy');
    save.next({});expect(m.deepdeckMacros[0].name).toBe('Copy12345');
  });
  it('keeps a draft separate on rejection', () => {
    m.macroName='Draft';m.saveMacro();save.error('offline');
    expect(m.macroName).toBe('Draft');expect(m.pending).toBeFalse();
    m.pressMacroKey(0);expect(m.macroName).toBe('Copy');
  });
  it('counts bytes of UTF-8 names', () => {
    m.macroName='ééééé';m.saveMacro();expect(api.updateMacro).not.toHaveBeenCalled();
  });
});
