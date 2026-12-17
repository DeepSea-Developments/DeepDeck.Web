import { ModalComponent } from './modal.component';
describe('Modal', () => {
  it('closes on cancellation', () => {
    const ref = jasmine.createSpyObj('dialog',['close']);
    new ModalComponent(ref, {email: ''}).onNoClick();
    expect(ref.close).toHaveBeenCalledTimes(1);
  });
});
