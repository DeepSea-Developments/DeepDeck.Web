import { KeymapComponent } from './keymap.component';
import { ConfirmationDialogComponent } from './confirmation-dialog/confirmation-dialog.component';
import { of, Subject, throwError } from 'rxjs';

describe('Managing layers', () => {
  let dialog: any, api: any, list: KeymapComponent;
  let rows: any[], saved: Subject<any>;
  beforeEach(() => {
    rows = [{name:'Work', uuid:'abc123', pos:0, active:true}, {name:'Other', uuid:'def456', pos:1, active:false}];
    saved = new Subject();
    dialog = jasmine.createSpyObj('dialog', ['open']);
    api = jasmine.createSpyObj('api', ['getLayersName','getLayersLayout','updateLayersLayout','deleteElement']);
    api.getLayersName.and.returnValue(of({data: rows}));
    api.getLayersLayout.and.returnValue(of({active:false, layer_color:'#112233', gesture_map:{left:8}}));
    api.updateLayersLayout.and.returnValue(saved);
    list = new KeymapComponent(dialog, api);
    list.ngOnInit();
  });

  it('protects the only active layer from both actions', () => {
    list.toggleActive(rows[0]);
    list.openConfirmationDialog(rows[0]);
    expect(dialog.open).not.toHaveBeenCalled();
    expect(api.getLayersLayout).not.toHaveBeenCalled();
  });

  it('changes only the flag and waits for a single acknowledged write', () => {
    list.toggleActive(rows[1]);
    list.toggleActive(rows[1]);
    expect(api.updateLayersLayout).toHaveBeenCalledOnceWith({
      uuid:'def456', active:true, layer_color:'#112233', gesture_map:{left:8}
    });
    expect(rows[1].active).toBeFalse();
    saved.next({});
    saved.complete();
    expect(list.lastActive(rows[0])).toBeFalse();
    expect(list.busy).toBeFalse();
  });

  it('blocks subsequent writes until an uncertain save is reloaded', () => {
    list.toggleActive(rows[1]);
    saved.error('lost reply');
    expect(list.error).toContain('unconfirmed');
    expect(rows[1].active).toBeFalse();
    list.toggleActive(rows[1]);
    expect(api.updateLayersLayout).toHaveBeenCalledTimes(1);
    list.loadLayers();
    expect(list.error).toBe('');
  });

  it('can recover from an offline layer list', () => {
    api.getLayersName.and.returnValue(throwError(() => 'offline'));
    list.loadLayers();
    expect(list.error).toContain('connection');
    expect(list.busy).toBeFalse();
  });

  it('reloads on confirmed deletion and leaves cancel alone', () => {
    dialog.open.and.returnValues({afterClosed:()=>of(false)}, {afterClosed:()=>of(true)});
    list.openConfirmationDialog(rows[1]);
    expect(api.getLayersName).toHaveBeenCalledTimes(1);
    list.openConfirmationDialog(rows[1]);
    expect(api.getLayersName).toHaveBeenCalledTimes(2);
  });

  for (const status of [403,503]) {
    it('guards against repeat deletion when status is ' + status, () => {
      const ref = jasmine.createSpyObj('ref',['close']);
      const box = new ConfirmationDialogComponent(ref, {element:rows[1]}, api);
      api.deleteElement.and.returnValue(saved);
      box.onConfirmClick();
      box.onConfirmClick();
      box.onCancelClick();
      expect(ref.close).not.toHaveBeenCalled();
      saved.error({status});
      expect(box.error).toContain(status === 403 ? 'Sign in' : 'unconfirmed');
      box.onConfirmClick();
      expect(api.deleteElement).toHaveBeenCalledTimes(1);
      box.onCancelClick();
      expect(ref.close).toHaveBeenCalledWith(true);
    });
  }
});
