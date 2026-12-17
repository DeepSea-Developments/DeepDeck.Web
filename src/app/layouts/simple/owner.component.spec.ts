import {OwnerComponent, inputName} from './owner.component';

describe('Deck tools',()=>{
  let c:OwnerComponent;
  beforeEach(()=>{c=new OwnerComponent();});
  afterEach(()=>{c.info=null;c.ngOnDestroy();});
  it('identifies all controls by physical component',()=>{
    const labels=Array.from({length:32},(_,i)=>inputName(i+1));
    expect(new Set(labels).size).toBe(32);
    expect(labels[16]).toContain('Left knob · clockwise');
    expect(labels[22]).toContain('Right knob · counterclockwise');
    expect(labels[31]).toContain('far');
  });
  it('does not send an unconfirmed reset',async()=>{
    const request=spyOn(window,'fetch');c.pending='reset';c.pending='';
    await c.confirm();expect(request).not.toHaveBeenCalled();
  });
  it('validates backup size before uploading',async()=>{
    const request=spyOn(window,'fetch');c.info={profileBytes:100};
    await c.inspect(new File(['X'],'x.ddp'));expect(request).not.toHaveBeenCalled();
    expect(c.message).toContain('compatible');
  });
  it('checks an import before offering confirmation', async ()=>{
    const request=spyOn(window,'fetch').and.resolveTo(new Response('{"layers":1}',{status:200}));
    c.info={profileBytes:1};await c.inspect(new File(['X'],'x.ddp'));
    expect(request).toHaveBeenCalledTimes(1);expect(c.pending).toBe('import');
  });
  it('does not treat a rejected code as a successful unlock',async()=>{
    spyOn(window,'fetch').and.resolveTo(new Response('',{status:403}));
    await c.unlock('123456');expect(c.message).toContain('Edit code');
  });
  it('tracks unique events only during an input test',async()=>{
    spyOn(window,'fetch').and.callFake(async()=>new Response('{"testing":true,"event":81}'));
    await c.refresh();await c.refresh();expect(c.seen.size).toBe(1);
  });
  it('shows disconnection if the board is offline',async()=>{
    spyOn(window,'fetch').and.rejectWith('offline');
    await c.refresh();expect(c.error).toContain('Connection lost');
  });
  it('does not send partial or malformed codes',async()=>{
    const request=spyOn(window,'fetch');
    for(const code of ['','123','000000','12345x']) await c.unlock(code);
    expect(request).not.toHaveBeenCalled();
    expect(c.message).toContain('six digits');
  });
  it('remembers the browser by default and supports a temporary login',async()=>{
    const request=spyOn(window,'fetch').and.callFake(async()=>new Response('{"unlocked":true}'));
    await c.unlock('123456');
    expect(JSON.parse(String(request.calls.first().args[1].body))).toEqual({code:123456,remember:true});
    c.remember=false;
    await c.unlock('234567');
    expect(JSON.parse(String(request.calls.argsFor(2)[1].body))).toEqual({code:234567,remember:false});
  });
  it('returns to sign in after revocation and clears private UI state',async()=>{
    spyOn(window,'fetch').and.resolveTo(new Response('{"unlocked":false}'));
    c.expanded=true;c.info={unlocked:true};c.pending='import';c.seen.add(1);
    c.file=new File(['x'],'test.ddp');
    await c.refresh();
    expect(c.info.unlocked).toBeFalse();
    expect(c.pending).toBe('');expect(c.seen.size).toBe(0);
    expect(c.expanded).toBeFalse();expect(c.file).toBeNull();
  });
  it('refreshes access when returning to a signed-in tab',async()=>{
    spyOnProperty(document,'hidden').and.returnValue(false);
    const refresh=spyOn(c,'refresh');
    c.recheckAccess();
    expect(refresh).not.toHaveBeenCalled();
    c.info={unlocked:true};
    c.recheckAccess();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it('explains when a login cookie is missing',async()=>{
    spyOn(window,'fetch').and.callFake(async()=>new Response('{"unlocked":false}'));
    await c.unlock('123456');
    expect(c.message).toContain('cookies');
  });
});
