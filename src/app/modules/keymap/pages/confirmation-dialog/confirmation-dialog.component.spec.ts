import { ConfirmationDialogComponent } from './confirmation-dialog.component';
import { of } from 'rxjs';

describe('Delete layer dialog', () => {
  const setup = () => {
    const ref = jasmine.createSpyObj('ref',['close']);
    const api = jasmine.createSpyObj('api',['deleteElement']);
    api.deleteElement.and.returnValue(of({}));
    const router: any = {navigateByUrl: () => Promise.resolve(), navigate: () => {}};
    return {ref, api, dialog: new ConfirmationDialogComponent(ref, {element:{uuid:'abc123'}}, api, router)};
  };
  it('makes no request on cancel', () => {
    const {dialog,api,ref}=setup();
    dialog.onCancelClick();
    expect(api.deleteElement).not.toHaveBeenCalled();
    expect(ref.close).toHaveBeenCalledWith(false);
  });
  it('deletes the selected ID only', () => {
    const {dialog,api,ref}=setup();
    dialog.onConfirmClick();
    expect(api.deleteElement).toHaveBeenCalledOnceWith('abc123');
    expect(ref.close).toHaveBeenCalledWith(true);
    expect(dialog.isLoading).toBeFalse();
  });
});
